import { and, asc, count, desc, eq, gte, ilike, sql } from 'drizzle-orm';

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
  ORDER_STATUSES,
  PIPELINE,
  type OrderStatus,
  type PatchableStatus,
} from '../lib/state-machine.js';
import { generateTrackingNumber } from '../lib/tracking.js';
import type {
  OrderDTO,
  OrderStatsDTO,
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

/** The statuses that represent outstanding work — everything before `delivered`. */
const ACTIVE_STATUSES: readonly OrderStatus[] = PIPELINE.filter((s) => s !== 'delivered');

/** `YYYY-MM-DD` in UTC, matching what `date_trunc(... at time zone 'UTC')` returns. */
function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * GET /orders/stats
 *
 * Six aggregate queries fired in parallel, none of which returns a row per
 * order. `date_trunc`/`count` do the work in Postgres; this function only
 * zero-fills the gaps, because a bar chart with missing days is a lying chart.
 *
 * Not part of the original brief — the brief's dashboard is the orders table.
 * It exists because "show visualizations" needs numbers the list endpoint
 * cannot give you without downloading the table (noted in README).
 */
export async function stats(db: DB, windowDays: number): Promise<OrderStatsDTO> {
  const today = new Date();
  const since = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  since.setUTCDate(since.getUTCDate() - (windowDays - 1));

  const createdDay = sql<string>`to_char(date_trunc('day', ${orders.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`;
  const changedDay = sql<string>`to_char(date_trunc('day', ${statusHistory.changedAt} at time zone 'UTC'), 'YYYY-MM-DD')`;

  const [statusRows, courierRows, createdRows, deliveredRows, weightRows, durationRows, activity] =
    await Promise.all([
      db.select({ status: orders.status, count: count() }).from(orders).groupBy(orders.status),

      db
        .select({ courierName: orders.courierName, status: orders.status, count: count() })
        .from(orders)
        .groupBy(orders.courierName, orders.status),

      db
        .select({ day: createdDay, count: count() })
        .from(orders)
        .where(gte(orders.createdAt, since))
        .groupBy(createdDay),

      db
        .select({ day: changedDay, count: count() })
        .from(statusHistory)
        .where(and(eq(statusHistory.status, 'delivered'), gte(statusHistory.changedAt, since)))
        .groupBy(changedDay),

      // ::float8 so postgres.js hands back a number — `sum(numeric)` arrives as
      // a string otherwise, and JSON.stringify would ship "12.50" to the client.
      db
        .select({ total: sql<number>`coalesce(sum(${orders.packageWeightKg}), 0)::float8` })
        .from(orders),

      db
        .select({
          avgHours: sql<
            number | null
          >`avg(extract(epoch from (${statusHistory.changedAt} - ${orders.createdAt})) / 3600.0)::float8`,
        })
        .from(statusHistory)
        .innerJoin(orders, eq(orders.id, statusHistory.orderId))
        .where(eq(statusHistory.status, 'delivered')),

      db
        .select({
          id: statusHistory.id,
          orderId: statusHistory.orderId,
          trackingNumber: orders.trackingNumber,
          customerName: orders.customerName,
          status: statusHistory.status,
          changedAt: statusHistory.changedAt,
          note: statusHistory.note,
        })
        .from(statusHistory)
        .innerJoin(orders, eq(orders.id, statusHistory.orderId))
        .orderBy(desc(statusHistory.changedAt), desc(statusHistory.id))
        .limit(8),
    ]);

  const counts = new Map(statusRows.map((r) => [r.status as OrderStatus, r.count]));
  const byStatus = ORDER_STATUSES.map((status) => ({ status, count: counts.get(status) ?? 0 }));

  const all = statusRows.reduce((sum, r) => sum + r.count, 0);
  const delivered = counts.get('delivered') ?? 0;
  const cancelled = counts.get('cancelled') ?? 0;
  const active = ACTIVE_STATUSES.reduce((sum, s) => sum + (counts.get(s) ?? 0), 0);
  const settled = delivered + cancelled;

  const couriers = new Map<string, { active: number; delivered: number; cancelled: number }>();
  for (const row of courierRows) {
    const name = row.courierName ?? 'Unassigned';
    const bucket = couriers.get(name) ?? { active: 0, delivered: 0, cancelled: 0 };
    const status = row.status as OrderStatus;
    if (status === 'delivered') bucket.delivered += row.count;
    else if (status === 'cancelled') bucket.cancelled += row.count;
    else bucket.active += row.count;
    couriers.set(name, bucket);
  }

  const byCourier = [...couriers.entries()]
    .map(([courierName, b]) => ({ courierName, ...b, total: b.active + b.delivered + b.cancelled }))
    .sort((a, b) => b.total - a.total || a.courierName.localeCompare(b.courierName));

  const createdByDay = new Map(createdRows.map((r) => [r.day, r.count]));
  const deliveredByDay = new Map(deliveredRows.map((r) => [r.day, r.count]));

  const daily = Array.from({ length: windowDays }, (_, i) => {
    const day = new Date(since);
    day.setUTCDate(day.getUTCDate() + i);
    const date = utcDayKey(day);
    return {
      date,
      created: createdByDay.get(date) ?? 0,
      delivered: deliveredByDay.get(date) ?? 0,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    windowDays,
    totals: {
      all,
      active,
      delivered,
      cancelled,
      totalWeightKg: Math.round((weightRows[0]?.total ?? 0) * 100) / 100,
      completionRate: settled === 0 ? null : delivered / settled,
      avgHoursToDeliver:
        durationRows[0]?.avgHours == null ? null : Math.round(durationRows[0].avgHours * 10) / 10,
    },
    byStatus,
    byCourier,
    daily,
    recentActivity: activity.map((row) => ({
      ...row,
      status: row.status as OrderStatus,
      changedAt: row.changedAt.toISOString(),
    })),
  };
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
