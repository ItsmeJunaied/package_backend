import postgres from 'postgres';
import * as schema from './schema.js';
export declare const sql: postgres.Sql<{}>;
export declare const db: import("drizzle-orm/postgres-js").PostgresJsDatabase<typeof schema> & {
    $client: postgres.Sql<{}>;
};
export type DB = typeof db;
/** The type of both `db` and the `tx` handle passed to `db.transaction()`. */
export type Executor = DB | Parameters<Parameters<DB['transaction']>[0]>[0];
export declare function closeDb(): Promise<void>;
