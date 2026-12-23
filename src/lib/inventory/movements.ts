import "server-only";

import { eq } from "drizzle-orm";

import { inventoryMovements, variants } from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tx";
import type { InventoryReason } from "@/lib/domain/enums";
import { lockVariants } from "@/lib/orders/locks";

import { queueBackInStockMails } from "./back-in-stock";

export type StockChange = { variantId: number; delta: number };

export type StockChangeResult =
  | {
      ok: true;
      changes: Array<{ variantId: number; before: number; after: number }>;
      productIds: number[];
      /** Back-in-stock mails, to deliver after the commit. */
      mailIds: number[];
    }
  /** A change would take more than there is. Nothing was written. */
  | { ok: false; variantId: number; stock: number };

/**
 * Changes stock and writes the ledger in one go (PLAN 5.2, 6.7), for
 * everything but placing an order, which has its own conditional update.
 * Each variant at most once. Locks them lowest id first.
 */
export async function changeStock(
  tx: Tx,
  changes: ReadonlyArray<StockChange>,
  cause: {
    reason: InventoryReason;
    ref?: { type: string; id: number };
    note: string | null;
    actorId: number | null;
  },
  now: Date,
): Promise<StockChangeResult> {
  const rows = await lockVariants(
    tx,
    changes.map((change) => change.variantId),
  );
  const planned = rows.map((row) => {
    const delta =
      changes.find((change) => change.variantId === row.id)?.delta ?? 0;
    return { row, delta, after: row.stock + delta };
  });
  if (planned.length !== changes.length) {
    throw new Error("changeStock: a variant is missing or listed twice");
  }
  const short = planned.find(({ after }) => after < 0);
  if (short) {
    return { ok: false, variantId: short.row.id, stock: short.row.stock };
  }

  for (const { row, delta, after } of planned) {
    if (delta === 0) continue;
    await tx
      .update(variants)
      .set({ stock: after, updatedAt: now })
      .where(eq(variants.id, row.id));
    await tx.insert(inventoryMovements).values({
      variantId: row.id,
      delta,
      reason: cause.reason,
      refType: cause.ref?.type ?? null,
      refId: cause.ref?.id ?? null,
      note: cause.note?.slice(0, 255) ?? null,
      actorId: cause.actorId,
      stockAfter: after,
      createdAt: now,
    });
  }

  const mailIds = await queueBackInStockMails(
    tx,
    planned
      .filter(({ row, after }) => row.stock === 0 && after > 0)
      .map(({ row }) => row.id),
    now,
  );
  return {
    ok: true,
    changes: planned.map(({ row, after }) => ({
      variantId: row.id,
      before: row.stock,
      after,
    })),
    productIds: [...new Set(rows.map((row) => row.productId))],
    mailIds,
  };
}
