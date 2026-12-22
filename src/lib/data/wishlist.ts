import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { db } from "@/lib/db/client";
import { wishlistItems } from "@/lib/db/schema";

import type { CardList } from "./catalog-types";
import { selectCards } from "./product-cards";

/** Per-customer reads: never cached (PLAN 2.2). */

export async function isWishlisted(
  userId: number,
  productId: number,
): Promise<boolean> {
  const [row] = await db
    .select({ id: wishlistItems.id })
    .from(wishlistItems)
    .where(
      and(
        eq(wishlistItems.userId, userId),
        eq(wishlistItems.productId, productId),
      ),
    );
  return row !== undefined;
}

/** Newest first. Products no longer on sale are left out. */
export async function getWishlist(
  userId: number,
  now: Date,
): Promise<CardList> {
  const rows = await db
    .select({ productId: wishlistItems.productId })
    .from(wishlistItems)
    .where(eq(wishlistItems.userId, userId))
    .orderBy(desc(wishlistItems.createdAt), desc(wishlistItems.id));
  return {
    items: await selectCards(
      rows.map((row) => row.productId),
      now,
    ),
    asOf: now.getTime(),
  };
}
