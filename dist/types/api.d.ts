import type { OrderStatus } from '../lib/state-machine.js';
/**
 * Wire-level shapes. The service layer maps Drizzle rows onto these before they
 * reach a route handler, which means:
 *
 *  - timestamps are ISO strings, not `Date` objects, so the type the RPC client
 *    infers matches what actually comes back over JSON;
 *  - `packageWeightKg` is a number, not Postgres `numeric`'s string;
 *  - nothing in the public API surface is coupled to Drizzle's internal types.
 */
export interface OrderDTO {
    id: string;
    trackingNumber: string;
    customerName: string;
    pickupAddress: string;
    dropoffAddress: string;
    packageWeightKg: number;
    status: OrderStatus;
    courierName: string | null;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
}
export interface StatusHistoryEntryDTO {
    id: string;
    status: OrderStatus;
    changedAt: string;
    note: string | null;
}
export interface OrderWithHistoryDTO extends OrderDTO {
    statusHistory: StatusHistoryEntryDTO[];
}
export interface PaginationMeta {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}
export interface Paginated<T> {
    data: T[];
    pagination: PaginationMeta;
}
export interface ErrorEnvelope {
    error: {
        code: string;
        message: string;
        details: unknown;
    };
}
