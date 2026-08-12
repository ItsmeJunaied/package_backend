import { relations } from 'drizzle-orm';
import {
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { createInsertSchema, createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';

import { ORDER_STATUSES, PATCHABLE_STATUSES } from '../lib/state-machine.js';

/**
 * The status pipeline is a fixed, closed set, so it is modelled as a Postgres
 * enum rather than a free-text column. That gives us a second line of defence at
 * the database layer even if application logic has a bug (DESIGN.md §6.4).
 */
export const orderStatusEnum = pgEnum('order_status', ORDER_STATUSES);

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    trackingNumber: varchar('tracking_number', { length: 20 }).notNull().unique(),
    customerName: varchar('customer_name', { length: 100 }).notNull(),
    pickupAddress: text('pickup_address').notNull(),
    dropoffAddress: text('dropoff_address').notNull(),
    packageWeightKg: numeric('package_weight_kg', {
      precision: 6,
      scale: 2,
      mode: 'number',
    }).notNull(),
    // Denormalised "current status". Kept consistent with status_history by the
    // transaction in order.service.ts — both writes succeed or neither does.
    status: orderStatusEnum('status').notNull().default('pending'),
    courierName: varchar('courier_name', { length: 100 }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('orders_status_idx').on(t.status),
    index('orders_created_at_idx').on(t.createdAt),
    index('orders_courier_name_idx').on(t.courierName),
    uniqueIndex('orders_tracking_number_uq').on(t.trackingNumber),
  ],
);

export const statusHistory = pgTable(
  'status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    status: orderStatusEnum('status').notNull(),
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
    // Not one of the brief's three required columns; useful for "cancelled by staff".
    note: text('note'),
  },
  (t) => [index('status_history_order_id_changed_at_idx').on(t.orderId, t.changedAt)],
);

/** Bonus (DESIGN.md §11) — the smallest table that makes JWT auth real. */
export const staff = pgTable('staff', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  name: varchar('name', { length: 100 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const ordersRelations = relations(orders, ({ many }) => ({
  statusHistory: many(statusHistory),
}));

export const statusHistoryRelations = relations(statusHistory, ({ one }) => ({
  order: one(orders, {
    fields: [statusHistory.orderId],
    references: [orders.id],
  }),
}));

/* ------------------------------------------------------------------------- */
/* Schema-derived validation (DESIGN.md §6.3)                                 */
/* ------------------------------------------------------------------------- */

/**
 * Generated from the table definition above, not hand-written alongside it.
 * Add a column once and the validator, the database and (via RPC) the
 * frontend's types all move together — no separate DTO layer to keep in sync.
 *
 * `status`, `id` and the timestamps are deliberately omitted: they are
 * server-controlled. Accepting `status` here would let a client skip the state
 * machine entirely at creation time.
 */
export const insertOrderSchema = createInsertSchema(orders, {
  customerName: (s) => s.trim().min(2).max(100),
  pickupAddress: (s) => s.trim().min(5).max(255),
  dropoffAddress: (s) => s.trim().min(5).max(255),
  packageWeightKg: () =>
    z.coerce
      .number()
      .positive('Package weight must be greater than 0')
      .max(9999.99, 'Package weight must be 9999.99 kg or less'),
  courierName: (s) => s.trim().min(2).max(100).nullish(),
}).pick({
  customerName: true,
  pickupAddress: true,
  dropoffAddress: true,
  packageWeightKg: true,
  courierName: true,
});

export const orderRowSchema = createSelectSchema(orders);

export const updateStatusSchema = z.object({
  // `cancelled` is intentionally absent — cancellation goes through DELETE /orders/:id.
  status: z.enum(PATCHABLE_STATUSES),
  note: z.string().trim().max(500).optional(),
});

export const listOrdersQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  courierName: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z
    .enum(['createdAt:desc', 'createdAt:asc', 'updatedAt:desc', 'updatedAt:asc'])
    .default('createdAt:desc'),
});

export const idParamSchema = z.object({
  id: z.string().uuid('Order id must be a UUID'),
});

/** How far back the dashboard's daily volume chart looks. */
export const statsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(14),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export type OrderRow = typeof orders.$inferSelect;
export type NewOrderRow = typeof orders.$inferInsert;
export type StatusHistoryRow = typeof statusHistory.$inferSelect;
export type StaffRow = typeof staff.$inferSelect;
export type CreateOrderInput = z.infer<typeof insertOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type StatsQuery = z.infer<typeof statsQuerySchema>;
