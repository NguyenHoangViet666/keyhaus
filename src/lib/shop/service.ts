import "server-only";

import { and, count, eq, exists, isNull } from "drizzle-orm";

import { isListed } from "@/lib/data/catalog-search";
import { db } from "@/lib/db/client";
import {
  products,
  stockSubscriptions,
  variants,
  wishlistItems,
} from "@/lib/db/schema";
import { withTransaction } from "@/lib/db/tx";
import type { StockSubscriptionInput } from "@/lib/validation/shop";

/** Customer actions around the catalog: wishlist and back-in-stock emails. */

export type WishlistResult = { ok: true } | { ok: false; reason: "not_found" };

/** Puts the wishlist in the wanted state; repeating it is harmless. */
export async function setWishlisted(
  userId: number,
  productId: number,
  wanted: boolean,
): Promise<WishlistResult> {
  if (!wanted) {
    await db
      .delete(wishlistItems)
      .where(
        and(
          eq(wishlistItems.userId, userId),
          eq(wishlistItems.productId, productId),
        ),
      );
    return { ok: true };
  }
  const [product] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, productId), isListed()));
  if (!product) return { ok: false, reason: "not_found" };
  await db
    .insert(wishlistItems)
    .values({ userId, productId })
    // unique(user_id, product_id): two clicks at once keep one row.
    .onDuplicateKeyUpdate({ set: { productId } });
  return { ok: true };
}

/** Unsent requests one address may have waiting: the form is public. */
export const MAX_PENDING_PER_EMAIL = 20;

export type SubscribeResult =
  { ok: true } | { ok: false; reason: "not_found" | "in_stock" | "too_many" };

/**
 * Registers an email for a sold-out variant (PLAN 5.2, 8.1). At most one
 * pending row per (variant, email); asking twice succeeds without a second
 * row, so the answer never tells whether an address is already registered.
 */
export async function subscribeToStock(
  input: StockSubscriptionInput,
  userId: number | null,
): Promise<SubscribeResult> {
  return withTransaction(async (tx) => {
    // Locking the variant puts identical requests in line: the second one
    // sees the first one's row.
    const [variant] = await tx
      .select({ stock: variants.stock })
      .from(variants)
      .where(
        and(
          eq(variants.id, input.variantId),
          eq(variants.isActive, true),
          exists(
            tx
              .select({ id: products.id })
              .from(products)
              .where(
                and(
                  eq(products.id, variants.productId),
                  eq(products.status, "active"),
                ),
              ),
          ),
        ),
      )
      .for("update");
    if (!variant) return { ok: false, reason: "not_found" };
    if (variant.stock > 0) return { ok: false, reason: "in_stock" };

    const pending = and(
      eq(stockSubscriptions.email, input.email),
      isNull(stockSubscriptions.notifiedAt),
    );
    const [existing] = await tx
      .select({ id: stockSubscriptions.id })
      .from(stockSubscriptions)
      .where(and(pending, eq(stockSubscriptions.variantId, input.variantId)));
    if (existing) return { ok: true };

    const [row] = await tx
      .select({ total: count() })
      .from(stockSubscriptions)
      .where(pending);
    if ((row?.total ?? 0) >= MAX_PENDING_PER_EMAIL) {
      return { ok: false, reason: "too_many" };
    }

    await tx
      .insert(stockSubscriptions)
      .values({ variantId: input.variantId, email: input.email, userId });
    return { ok: true };
  });
}
