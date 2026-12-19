import "server-only";

import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { getEnv } from "../env";
import * as schema from "./schema";

/**
 * MySQL pool + Drizzle instance (PLAN 9, Phase 1).
 *
 * - `connectionLimit: 10`, `timezone: 'Z'`: JS Dates are written/read as UTC.
 * - Each new connection also pins its session `time_zone` to UTC, so
 *   `CURRENT_TIMESTAMP(3)` defaults are UTC even on a server that is not.
 * - In development the pool is cached on `globalThis` so hot reloads do not
 *   open a new pool on every edit.
 */

export type Schema = typeof schema;
export type Db = MySql2Database<Schema>;

type DbGlobal = typeof globalThis & {
  __keyhausPool?: mysql.Pool;
  __keyhausDb?: Db;
};

const globalForDb = globalThis as DbGlobal;

function createPool(): mysql.Pool {
  const pool = mysql.createPool({
    uri: getEnv().DATABASE_URL,
    connectionLimit: 10,
    timezone: "Z",
    charset: "UTF8MB4_UNICODE_CI",
    waitForConnections: true,
  });
  // `pool.pool` is the callback-style pool that emits new raw connections.
  pool.pool.on("connection", (connection) => {
    connection.query("SET time_zone = '+00:00'", (error) => {
      if (error) console.error("[db] could not set session time_zone", error);
    });
  });
  return pool;
}

function createDb(pool: mysql.Pool): Db {
  return drizzle({ client: pool, schema, mode: "default" });
}

export const pool: mysql.Pool = globalForDb.__keyhausPool ?? createPool();
export const db: Db = globalForDb.__keyhausDb ?? createDb(pool);

if (getEnv().NODE_ENV !== "production") {
  globalForDb.__keyhausPool = pool;
  globalForDb.__keyhausDb = db;
}

/** Closes the pool. For scripts and tests only; the app keeps it open. */
export async function closeDb(): Promise<void> {
  if (globalForDb.__keyhausPool === pool) {
    delete globalForDb.__keyhausPool;
    delete globalForDb.__keyhausDb;
  }
  await pool.end();
}
