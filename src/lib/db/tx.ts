import "server-only";

import type { MySqlTransactionConfig } from "drizzle-orm/mysql-core";

import { db, type Db } from "./client";
import { retryOnDeadlock, type RetryOptions } from "./retry";

/** The transaction handle Drizzle passes to `db.transaction(fn)`. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Anything that can run queries: the shared `db` or an open transaction. */
export type DbOrTx = Db | Tx;

export type WithTransactionOptions = RetryOptions & {
  config?: MySqlTransactionConfig;
};

/**
 * Runs `fn` inside a transaction. On `ER_LOCK_DEADLOCK` MySQL has already
 * rolled the transaction back, so the whole callback is run again from the
 * start (once by default, PLAN 6.7). Any other error rolls back and rethrows.
 *
 * `fn` must therefore be safe to re-run: read everything it needs inside the
 * transaction and keep side effects (emails, cache tags) outside of it.
 */
export function withTransaction<T>(
  fn: (tx: Tx) => Promise<T>,
  { config, ...retry }: WithTransactionOptions = {},
): Promise<T> {
  return retryOnDeadlock(() => db.transaction(fn, config), retry);
}
