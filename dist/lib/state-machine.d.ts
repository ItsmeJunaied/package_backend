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
export declare const ORDER_STATUSES: readonly ["pending", "picked_up", "in_transit", "out_for_delivery", "delivered", "cancelled"];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
/** The five states an order walks through on the happy path, in order. */
export declare const PIPELINE: readonly OrderStatus[];
/** Reachable only via `PATCH /orders/:id/status` — forward motion only. */
export declare const FORWARD_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]>;
/** Reachable only via `DELETE /orders/:id`. */
export declare const CANCELLABLE_FROM: readonly OrderStatus[];
/**
 * Statuses a `PATCH /orders/:id/status` body may legally ask for. `pending` is
 * the server-assigned starting state and nothing transitions back into it;
 * `cancelled` is DELETE's exclusively. Anything else here is a 400 (bad enum
 * value) rather than a 409 (legal value, illegal move).
 */
export declare const PATCHABLE_STATUSES: readonly ["picked_up", "in_transit", "out_for_delivery", "delivered"];
export type PatchableStatus = (typeof PATCHABLE_STATUSES)[number];
export declare function canTransition(from: OrderStatus, to: OrderStatus): boolean;
export declare function canCancel(from: OrderStatus): boolean;
export declare function isTerminal(status: OrderStatus): boolean;
