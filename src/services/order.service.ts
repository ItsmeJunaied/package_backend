import { and, asc, count, desc, eq, ilike } from 'drizzle-orm';

import type { DB } from '../db/client.js';
import {
  orders,
  statusHistory,
  type CreateOrderInput,
  type ListOrdersQuery,
  type OrderRow,
  type StatusHistoryRow,
} from '../db/schema.js';
import { ConflictError, NotFoundError } from '../lib/errors.js';
import {
  canCancel,
  canTransition,
  FORWARD_TRANSITIONS,
  type OrderStatus,
  type PatchableStatus,
} from '../lib/state-machine.js';
import { generateTrackingNumber } from '../lib/tracking.js';
import type {
  OrderDTO,
  OrderWithHistoryDTO,
  Paginated,
  StatusHistoryEntryDTO,
} from '../types/api.js';

const UNIQUE_VIOLATION = '23505';

function toOrderDTO(row: OrderRow): OrderDTO {
  return {
    id: row.id,
    trackingNumber: row.trackingNumber,
    customerName: row.customerName,
    pickupAddress: row.pickupAddress,
    dropoffAddress: row.dropoffAddress,
    packageWeightKg: row.packageWeightKg,
    status: row.status,
    courierName: row.courierName,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toHistoryDTO(row: StatusHistoryRow): StatusHistoryEntryDTO {
  return {
    id: row.id,
    status: row.status,
    changedAt: row.changedAt.toISOString(),
    note: row.note,
  };
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === UNIQUE_VIOLATION;
}

/**
 * POST /orders
 *
 * The order row and its first history entry are written in one transaction, so
 * an order can never exist without the `pending` row that opens its audit trail.
 * `status` is server-assigned and never read from client input.
 */
export async function create(db: DB, input: CreateOrderInput): Promise<OrderDTO> {
  // A collision on an 8-character code is vanishingly unlikely, but the DB is
  // the authority on uniqueness — so retry on its verdict rather than pre-checking.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(orders)
          .values({
            trackingNumber: generateTrackingNumber(),
            customerName: input.customerName,
            pickupAddress: input.pickupAddress,
            dropoffAddress: input.dropoffAddress,
            packageWeightKg: input.packageWeightKg,
            courierName: input.courierName ?? null,
            status: 'pending',
          })
          .returning();

        if (!created) throw new Error('Insert returned no row');

        await tx.insert(statusHistory).values({
          orderId: created.id,
          status: 'pending',
          note: 'Order created',
        });

        return toOrderDTO(created);
      });
    } catch (err) {
      if (isUniqueViolation(err) && attempt < 4) continue;
      throw err;
    }
  }

  /* c8 ignore next */
  throw new Error('Could not allocate a unique tracking number');
}

/**
 * GET /orders
 *
 * Cancelled orders are included by default. Hiding them would make DELETE look
 * broken to anyone who re-fetches the list right after calling it (DESIGN.md §8.2).
 */
export async function list(db: DB, query: ListOrdersQuery): Promise<Paginated<OrderDTO>> {
  const { page, limit, status, courierName, sort } = query;

  const filters = [
    status ? eq(orders.status, status) : undefined,
    courierName ? ilike(orders.courierName, courierName) : undefined,
  ].filter((f) => f !== undefined);

  const where = filters.length > 0 ? and(...filters) : undefined;

  const [sortField, sortDirection] = sort.split(':') as ['createdAt' | 'updatedAt', 'asc' | 'desc'];
  const column = sortField === 'updatedAt' ? orders.updatedAt : orders.createdAt;
  const orderBy = sortDirection === 'asc' ? asc(column) : desc(column);

  const [rows, [totals]] = await Promise.all([
    db
      .select()
      .from(orders)
      .where(where)
      .orderBy(orderBy, desc(orders.id))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ value: count() }).from(orders).where(where),
  ]);

  const total = totals?.value ?? 0;

  return {
    data: rows.map(toOrderDTO),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/** GET /orders/:id — the order plus its full audit trail, oldest first. */
export async function getWithHistory(db: DB, id: string): Promise<OrderWithHistoryDTO> {
  const order = await db.query.orders.findFirst({ where: eq(orders.id, id) });
  if (!order) throw new NotFoundError(`Order ${id} not found`);

  const history = await db
    .select()
    .from(statusHistory)
    .where(eq(statusHistory.orderId, id))
    .orderBy(asc(statusHistory.changedAt), asc(statusHistory.id));

  return { ...toOrderDTO(order), statusHistory: history.map(toHistoryDTO) };
}

/**
 * PATCH /orders/:id/status
 *
 * The two writes that must not drift apart — updating the denormalised
 * `orders.status` and appending to `status_history` — happen inside one
 * transaction. History is append-only: nothing here ever updates a history row.
 */
export async function transitionStatus(
  db: DB,
  id: string,
  next: PatchableStatus,
  note?: string,
): Promise<OrderWithHistoryDTO> {
  const updated = await db.transaction(async (tx) => {
    const order = await tx.query.orders.findFirst({ where: eq(orders.id, id) });
    if (!order || order.deletedAt) throw new NotFoundError(`Order ${id} not found`);

    const current = order.status as OrderStatus;

    if (!canTransition(current, next)) {
      const allowed = FORWARD_TRANSITIONS[current];
      throw new ConflictError(
        allowed.length === 0
          ? `Order is ${current}, which is a terminal state — no further status changes are possible`
          : `Cannot transition from ${current} to ${next}. Allowed next: ${allowed.join(', ')}`,
        { from: current, to: next, allowed },
      );
    }

    const [row] = await tx
      .update(orders)
      .set({ status: next, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();

    if (!row) throw new NotFoundError(`Order ${id} not found`);

    await tx.insert(statusHistory).values({ orderId: id, status: next, note: note ?? null });

    return row;
  });

  return getWithHistory(db, updated.id);
}

/**
 * DELETE /orders/:id
 *
 * Soft delete, reconciled with the state machine: the row is never physically
 * removed — `deletedAt` is stamped, the status moves to `cancelled`, and a
 * history row records it, so the audit trail survives the deletion.
 */
export async function cancel(db: DB, id: string, note?: string): Promise<OrderWithHistoryDTO> {
  await db.transaction(async (tx) => {
    const order = await tx.query.orders.findFirst({ where: eq(orders.id, id) });
    if (!order) throw new NotFoundError(`Order ${id} not found`);

    const current = order.status as OrderStatus;

    if (!canCancel(current)) {
      throw new ConflictError(
        current === 'delivered'
          ? 'Cannot cancel an order that has already been delivered'
          : 'Order is already cancelled',
        { from: current },
      );
    }

    const now = new Date();

    await tx
      .update(orders)
      .set({ status: 'cancelled', deletedAt: now, updatedAt: now })
      .where(eq(orders.id, id));

    await tx.insert(statusHistory).values({
      orderId: id,
      status: 'cancelled',
      note: note ?? 'Cancelled by staff',
    });
  });

  return getWithHistory(db, id);
}
