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

/**
 * `GET /orders/stats` — everything the dashboard draws, aggregated in Postgres.
 *
 * A dashboard built by paging through `GET /orders` and counting in the browser
 * is correct only while the whole table fits under the 100-row page cap. These
 * are GROUP BY queries, so the payload stays the same size whether there are
 * nine orders or nine hundred thousand.
 */
export interface OrderStatsDTO {
  generatedAt: string;
  windowDays: number;
  totals: {
    all: number;
    /** pending + picked_up + in_transit + out_for_delivery. */
    active: number;
    delivered: number;
    cancelled: number;
    totalWeightKg: number;
    /** delivered / (delivered + cancelled), or null while nothing has settled. */
    completionRate: number | null;
    /** Mean hours from order creation to the first `delivered` history row. */
    avgHoursToDeliver: number | null;
  };
  /** All six statuses, zero-filled, in pipeline order. */
  byStatus: Array<{ status: OrderStatus; count: number }>;
  byCourier: Array<{
    courierName: string;
    active: number;
    delivered: number;
    cancelled: number;
    total: number;
  }>;
  /** One entry per UTC day in the window, zero-filled, oldest first. */
  daily: Array<{ date: string; created: number; delivered: number }>;
  recentActivity: Array<{
    id: string;
    orderId: string;
    trackingNumber: string;
    customerName: string;
    status: OrderStatus;
    changedAt: string;
    note: string | null;
  }>;
}

export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    details: unknown;
  };
}
