import type { RowDataPacket } from "mysql2/promise";

import { pool } from "@/lib/db/client";
import { currentDatabaseName, resetDatabase } from "@/lib/db/reset";
import { assertTestDatabase } from "@/lib/db/safety";

/**
 * Drops every table of the test database and re-applies all migrations, so a
 * test file never depends on what an earlier run left behind (PLAN 12.2).
 */
export async function resetTestDatabase(): Promise<void> {
  assertTestDatabase(await currentDatabaseName());
  await resetDatabase();
}

/** Raw SQL helper for assertions. */
export async function query<T extends object = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const [rows] = await pool.query<RowDataPacket[]>(sql, params);
  return rows as unknown as T[];
}

/** First column of the first row, as a number. */
export async function scalar(
  sql: string,
  params: unknown[] = [],
): Promise<number> {
  const [row] = await query(sql, params);
  if (!row) throw new Error(`no row returned for: ${sql}`);
  return Number(Object.values(row)[0]);
}

/** Row count of every table in the current database (except the migration journal). */
export async function tableCounts(): Promise<Record<string, number>> {
  const tables = await query<{ name: string }>(
    `SELECT TABLE_NAME AS name FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
        AND TABLE_NAME <> '__drizzle_migrations'
      ORDER BY TABLE_NAME`,
  );
  const counts: Record<string, number> = {};
  for (const { name } of tables) {
    counts[name] = await scalar(`SELECT COUNT(*) FROM \`${name}\``);
  }
  return counts;
}
