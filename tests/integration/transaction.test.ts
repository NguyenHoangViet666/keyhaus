import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { closeDb, db } from "@/lib/db/client";
import { isDeadlockError } from "@/lib/db/retry";
import { withTransaction, type Tx } from "@/lib/db/tx";

import { query, resetTestDatabase } from "./helpers/test-db";

// withTransaction (PLAN 6.7): commit, rollback, and one retry on a real
// InnoDB deadlock. Uses a scratch table so it does not depend on the seed.

beforeAll(async () => {
  await resetTestDatabase();
  await db.execute(
    sql`CREATE TABLE tx_probe (id INT PRIMARY KEY, v INT NOT NULL) ENGINE=InnoDB`,
  );
});

beforeEach(async () => {
  await db.execute(sql`DELETE FROM tx_probe`);
  await db.execute(sql`INSERT INTO tx_probe (id, v) VALUES (1, 0), (2, 0)`);
});

afterAll(async () => {
  await db.execute(sql`DROP TABLE IF EXISTS tx_probe`);
  await closeDb();
});

const values = async () =>
  (
    await query<{ id: number; v: number }>(
      "SELECT id, v FROM tx_probe ORDER BY id",
    )
  ).map((row) => row.v);

const bump = (tx: Tx, id: number) =>
  tx.execute(sql`UPDATE tx_probe SET v = v + 1 WHERE id = ${id}`);

/** Resolves once `parties` callers are waiting, so both transactions hold their first lock. */
function barrier(parties: number) {
  let waiting = 0;
  let release!: () => void;
  const open = new Promise<void>((resolve) => {
    release = resolve;
  });
  return async () => {
    waiting += 1;
    if (waiting >= parties) release();
    await open;
  };
}

/**
 * Two transactions lock rows 1 and 2 in opposite order: InnoDB detects the
 * cycle and rolls one of them back with ER_LOCK_DEADLOCK.
 */
function crossedTransactions(retries: number) {
  const arrive = barrier(2);
  const retried: number[] = [];
  const run = (first: number, second: number) => {
    let attempt = 0;
    return withTransaction(
      async (tx) => {
        attempt += 1;
        await bump(tx, first);
        if (attempt === 1) await arrive();
        await bump(tx, second);
      },
      { retries, onRetry: (_error, n) => retried.push(n) },
    );
  };
  return { settled: Promise.allSettled([run(1, 2), run(2, 1)]), retried };
}

describe("withTransaction", () => {
  it("commits when the callback succeeds", async () => {
    const result = await withTransaction(async (tx) => {
      await bump(tx, 1);
      await bump(tx, 2);
      return "done";
    });
    expect(result).toBe("done");
    expect(await values()).toEqual([1, 1]);
  });

  it("rolls everything back when the callback throws", async () => {
    await expect(
      withTransaction(async (tx) => {
        await bump(tx, 1);
        await bump(tx, 2);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await values()).toEqual([0, 0]);
  });

  it("does not retry errors other than deadlocks", async () => {
    let attempts = 0;
    await expect(
      withTransaction(async (tx) => {
        attempts += 1;
        await tx.execute(sql`INSERT INTO tx_probe (id, v) VALUES (1, 0)`); // duplicate key
      }),
    ).rejects.toThrow();
    expect(attempts).toBe(1);
  });

  it("re-runs the losing transaction once after a real deadlock", async () => {
    const { settled, retried } = crossedTransactions(1);
    const results = await settled;
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
    expect(retried).toEqual([1]);
    // Both transactions applied both updates exactly once.
    expect(await values()).toEqual([2, 2]);
  });

  it("surfaces the deadlock when retries are disabled", async () => {
    const { settled, retried } = crossedTransactions(0);
    const results = await settled;
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(isDeadlockError((rejected[0] as PromiseRejectedResult).reason)).toBe(
      true,
    );
    expect(retried).toEqual([]);
    // Only the surviving transaction's updates remain.
    expect(await values()).toEqual([1, 1]);
  });
});
