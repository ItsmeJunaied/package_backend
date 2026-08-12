/**
 * The delivery status pipeline (DESIGN.md §7).
 *
 * Two separate maps on purpose:
 *
 *  - FORWARD_TRANSITIONS is what `PATCH /orders/:id/status` is allowed to do.
 *  - CANCELLABLE_FROM is what `DELETE /orders/:id` is allowed to do.
 *
 * `cancelled` deliberately does NOT appear in FORWARD_TRANSITIONS. The brief gives
 * cancellation its own verb (DELETE), so letting PATCH also produce `cancelled`
 * would mean two endpoints performing the same state change through different HTTP
 * semantics. See the Design Decision in DESIGN.md §8.
 */

export const ORDER_STATUSES = [
  'pending',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** The five states an order walks through on the happy path, in order. */
export const PIPELINE: readonly OrderStatus[] = [
  'pending',
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
];

/** Reachable only via `PATCH /orders/:id/status` — forward motion only. */
export const FORWARD_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['picked_up'],
  picked_up: ['in_transit'],
  in_transit: ['out_for_delivery'],
  out_for_delivery: ['delivered'],
  delivered: [],
  cancelled: [],
};

/** Reachable only via `DELETE /orders/:id`. */
export const CANCELLABLE_FROM: readonly OrderStatus[] = [
  'pending',
  'picked_up',
  'in_transit',
  'out_for_delivery',
];

/**
 * Statuses a `PATCH /orders/:id/status` body may legally ask for. `pending` is
 * the server-assigned starting state and nothing transitions back into it;
 * `cancelled` is DELETE's exclusively. Anything else here is a 400 (bad enum
 * value) rather than a 409 (legal value, illegal move).
 */
export const PATCHABLE_STATUSES = [
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
] as const;

export type PatchableStatus = (typeof PATCHABLE_STATUSES)[number];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return FORWARD_TRANSITIONS[from].includes(to);
}

export function canCancel(from: OrderStatus): boolean {
  return CANCELLABLE_FROM.includes(from);
}

export function isTerminal(status: OrderStatus): boolean {
  return FORWARD_TRANSITIONS[status].length === 0;
}
