import "server-only";

import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { products, stockSubscriptions, variants } from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tx";
import { getEnv } from "@/lib/env";
import { backInStockEmail } from "@/lib/mail/stock-templates";
import { queueMail } from "@/lib/mail/transport";

/**
 * Mails everybody who asked to hear about these variants, once (PLAN 6.7).
 * Call it in the transaction that makes them available: stock goes from 0 to
 * more than 0, or a variant with stock is put on sale again. Requests for a
 * variant that is not on sale keep waiting for the latter.
 * Returns the outbox ids to deliver after the commit.
 */
export async function queueBackInStockMails(
  tx: Tx,
  variantIds: ReadonlyArray<number>,
  now: Date,
): Promise<number[]> {
  if (variantIds.length === 0) return [];
  const waits = and(
    inArray(stockSubscriptions.variantId, [...variantIds]),
    isNull(stockSubscriptions.notifiedAt),
  );
  // Two restocks at the same moment: the second finds nothing left to send.
  await tx
    .select({ id: stockSubscriptions.id })
    .from(stockSubscriptions)
    .where(waits)
    .orderBy(asc(stockSubscriptions.id))
    .for("update");
  const waiting = await tx
    .select({
      id: stockSubscriptions.id,
      email: stockSubscriptions.email,
      sku: variants.sku,
      variantName: variants.name,
      productName: products.name,
      slug: products.slug,
    })
    .from(stockSubscriptions)
    .innerJoin(variants, eq(variants.id, stockSubscriptions.variantId))
    .innerJoin(products, eq(products.id, variants.productId))
    .where(
      and(waits, eq(variants.isActive, true), eq(products.status, "active")),
    )
    .orderBy(asc(stockSubscriptions.id));
  if (waiting.length === 0) return [];

  const mailIds: number[] = [];
  const told = new Set<string>();
  for (const { email, sku, slug, productName, variantName } of waiting) {
    // The same address may have asked twice before the check existed.
    const key = `${sku} ${email}`;
    if (told.has(key)) continue;
    told.add(key);
    const productUrl = new URL(
      `/p/${slug}?v=${encodeURIComponent(sku)}`,
      getEnv().APP_URL,
    ).href;
    const mail = backInStockEmail({ productName, variantName, productUrl });
    mailIds.push(await queueMail({ to: email, ...mail }, tx));
  }
  await tx
    .update(stockSubscriptions)
    .set({ notifiedAt: now, updatedAt: now })
    .where(
      inArray(
        stockSubscriptions.id,
        waiting.map((row) => row.id),
      ),
    );
  return mailIds;
}
