import { sql } from "drizzle-orm";
import { bigint, datetime, int } from "drizzle-orm/mysql-core";

/**
 * Column helpers shared by every table (PLAN 5).
 *
 * - Primary keys: `bigint unsigned auto_increment`, exposed as `number` in TS
 *   (ids stay far below 2^53).
 * - Times: `datetime(3)` stored in UTC. Drizzle reads/writes them as UTC strings,
 *   the pool also pins the session time zone to UTC (see client.ts).
 * - Money: `int unsigned`, whole VND, never floats (PLAN 3.2).
 *
 * Imports in this folder are relative on purpose: drizzle-kit loads these files
 * outside the Next.js/tsconfig path alias resolution.
 */

export const id = () =>
  bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey();

/** Foreign key column (`bigint unsigned`), add `.notNull()` / `.references()` at the call site. */
export const fk = (name: string) =>
  bigint(name, { mode: "number", unsigned: true });

/** Nullable UTC timestamp with millisecond precision. */
export const dateTime = (name: string) =>
  datetime(name, { mode: "date", fsp: 3 });

/** Whole-VND money amount. */
export const money = (name: string) => int(name, { unsigned: true });

export const createdAt = () =>
  dateTime("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`);

/**
 * `updated_at` is refreshed by Drizzle on every `db.update()` (`$onUpdate`).
 * MySQL's own `ON UPDATE CURRENT_TIMESTAMP` is not used: drizzle-kit emits it
 * without the `(3)` precision, which MySQL rejects for `datetime(3)`
 * (see DECISIONS.md). Raw SQL updates must set `updated_at` themselves.
 */
export const updatedAt = () =>
  dateTime("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date());

/** `created_at` + `updated_at` for regular (non append-only) tables. */
export const timestamps = () => ({
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
