import type { RowDataPacket } from "mysql2/promise";

import { pool } from "@/lib/db/client";

type Statement = { sql: string; params: unknown[] };

/**
 * Makes calls overlap for sure instead of hoping for it. A separate
 * connection locks a row they all need; the calls start and run until every
 * one of them is stuck on it; then the row is released and MySQL decides.
 * `changes` are what the holder of the lock writes just before it lets go.
 */
export async function raceFor<T>(
  lock: Statement,
  calls: ReadonlyArray<() => Promise<T>>,
  changes: ReadonlyArray<Statement> = [],
): Promise<PromiseSettledResult<T>[]> {
  const holder = await pool.getConnection();
  try {
    await holder.beginTransaction();
    await holder.query(lock.sql, lock.params);
    const running = Promise.allSettled(calls.map((call) => call()));

    // A blocked statement shows up as a running query of this user.
    let steady = 0;
    const deadline = Date.now() + 10_000;
    while (steady < 3) {
      if (Date.now() > deadline) {
        throw new Error(`only some of the ${calls.length} calls got stuck`);
      }
      const [rows] = await holder.query<RowDataPacket[]>(
        `SELECT COUNT(*) AS waiting FROM information_schema.PROCESSLIST
          WHERE DB = DATABASE() AND COMMAND = 'Query' AND ID <> CONNECTION_ID()`,
      );
      steady = Number(rows[0]?.waiting) >= calls.length ? steady + 1 : 0;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    for (const { sql, params } of changes) await holder.query(sql, params);
    await holder.commit();
    return await running;
  } finally {
    await holder.rollback();
    holder.release();
  }
}

/** The values of calls that must all have finished without an error. */
export function values<T>(
  results: ReadonlyArray<PromiseSettledResult<T>>,
): T[] {
  return results.map((result) => {
    if (result.status === "rejected") throw result.reason;
    return result.value;
  });
}
