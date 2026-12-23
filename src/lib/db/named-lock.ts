import "server-only";

import { drizzle } from "drizzle-orm/mysql2";
import type { RowDataPacket } from "mysql2/promise";

import { pool, type Db } from "./client";
import * as schema from "./schema";

/**
 * Runs `fn` while nobody else holds a lock with one of these names, in this
 * process or another one (MySQL `GET_LOCK`). For checks about rows that do
 * not exist yet, where there is nothing to lock.
 *
 * Statements of `fn` commit one by one. It must be quick, a few statements:
 * whoever waits for the name keeps a connection of the pool. Take several
 * names in the same order everywhere. null: the names were not free in time.
 */
export async function withNamedLocks<T>(
  names: ReadonlyArray<string>,
  fn: (connection: Db) => Promise<T>,
  waitSeconds = 5,
): Promise<T | null> {
  const connection = await pool.getConnection();
  let clean = false;
  try {
    let result: T | null = null;
    let locked = true;
    for (const name of names) {
      const [rows] = await connection.query<RowDataPacket[]>(
        "SELECT GET_LOCK(?, ?) AS locked",
        [name, waitSeconds],
      );
      if (rows[0]?.locked !== 1) {
        locked = false;
        break;
      }
    }
    if (locked) {
      result = await fn(
        drizzle({ client: connection, schema, mode: "default" }) as Db,
      );
    }
    await connection.query("SELECT RELEASE_ALL_LOCKS()");
    clean = true;
    return result;
  } finally {
    // The locks end with the connection, so one that may still hold some
    // must not go back into the pool.
    if (clean) connection.release();
    else connection.destroy();
  }
}
