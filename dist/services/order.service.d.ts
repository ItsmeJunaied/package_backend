import type { DB } from '../db/client.js';
import { type CreateOrderInput, type ListOrdersQuery } from '../db/schema.js';
import { type PatchableStatus } from '../lib/state-machine.js';
import type { OrderDTO, OrderWithHistoryDTO, Paginated } from '../types/api.js';
/**
 * POST /orders
 *
 * The order row and its first history entry are written in one transaction, so
 * an order can never exist without the `pending` row that opens its audit trail.
 * `status` is server-assigned and never read from client input.
 */
export declare function create(db: DB, input: CreateOrderInput): Promise<OrderDTO>;
/**
 * GET /orders
 *
 * Cancelled orders are included by default. Hiding them would make DELETE look
 * broken to anyone who re-fetches the list right after calling it (DESIGN.md §8.2).
 */
export declare function list(db: DB, query: ListOrdersQuery): Promise<Paginated<OrderDTO>>;
/** GET /orders/:id — the order plus its full audit trail, oldest first. */
export declare function getWithHistory(db: DB, id: string): Promise<OrderWithHistoryDTO>;
/**
 * PATCH /orders/:id/status
 *
 * The two writes that must not drift apart — updating the denormalised
 * `orders.status` and appending to `status_history` — happen inside one
 * transaction. History is append-only: nothing here ever updates a history row.
 */
export declare function transitionStatus(db: DB, id: string, next: PatchableStatus, note?: string): Promise<OrderWithHistoryDTO>;
/**
 * DELETE /orders/:id
 *
 * Soft delete, reconciled with the state machine: the row is never physically
 * removed — `deletedAt` is stamped, the status moves to `cancelled`, and a
 * history row records it, so the audit trail survives the deletion.
 */
export declare function cancel(db: DB, id: string, note?: string): Promise<OrderWithHistoryDTO>;
