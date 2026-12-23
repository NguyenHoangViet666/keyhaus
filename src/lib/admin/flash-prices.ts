import "server-only";

import { and, eq, gt, inArray, max } from "drizzle-orm";

import { flashSaleItems, flashSales } from "@/lib/db/schema";
import type { DbOrTx } from "@/lib/db/tx";

/**
 * Highest flash-sale price of each variant, over the sales that run now or
 * later. Whoever changes a price or a flash sale holds the variant lock, so
 * the two cannot pass each other.
 */
export async function flashPrices(
  executor: DbOrTx,
  variantIds: ReadonlyArray<number>,
  now: Date,
): Promise<Map<number, number>> {
  if (variantIds.length === 0) return new Map();
  const rows = await executor
    .select({
      variantId: flashSaleItems.variantId,
      salePrice: max(flashSaleItems.salePrice),
    })
    .from(flashSaleItems)
    .innerJoin(flashSales, eq(flashSales.id, flashSaleItems.flashSaleId))
    .where(
      and(
        inArray(flashSaleItems.variantId, [...variantIds]),
        eq(flashSales.isActive, true),
        gt(flashSales.endsAt, now),
      ),
    )
    .groupBy(flashSaleItems.variantId);
  return new Map(rows.map((row) => [row.variantId, row.salePrice ?? 0]));
}
