import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { env } from '../env.js';
import * as schema from './schema.js';

/**
 * Neon's pooled connection strings carry `channel_binding=require`, which
 * postgres.js forwards to the server as an unknown startup parameter. TLS is
 * still enforced via `ssl: 'require'` below, so we strip it here rather than
 * asking every developer to hand-edit the string Neon gives them.
 */
function normalizeConnectionString(raw: string): string {
  try {
    const url = new URL(raw);
    url.searchParams.delete('channel_binding');
    url.searchParams.delete('sslmode');
    return url.toString();
  } catch {
    return raw;
  }
}

export const sql = postgres(normalizeConnectionString(env.DATABASE_URL), {
  ssl: 'require',
  // Neon's pooler runs PgBouncer in transaction mode, which cannot hold
  // server-side prepared statements across checkouts.
  prepare: false,
  max: 10,
  idle_timeout: 20,
  connect_timeout: 30,
});

export const db = drizzle(sql, { schema, casing: 'snake_case' });

export type DB = typeof db;
/** The type of both `db` and the `tx` handle passed to `db.transaction()`. */
export type Executor = DB | Parameters<Parameters<DB['transaction']>[0]>[0];

export async function closeDb(): Promise<void> {
  await sql.end({ timeout: 5 });
}
