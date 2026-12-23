import "server-only";

import { and, avg, count, eq } from "drizzle-orm";

import { findReceivedOrder } from "@/lib/data/after-sales";
import { products, reviews } from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import { canEditReview } from "@/lib/domain/reviews";
import { lockUser, ORDER_TX } from "@/lib/orders/locks";
import type { ReviewInput } from "@/lib/validation/after-sales";

/** Writing and changing reviews (PLAN 6.9). */

export type SaveReviewResult =
  | { ok: true; created: boolean }
  | {
      ok: false;
      /** `too_old`: written more than 30 days ago. */
      reason: "not_received" | "too_old";
    };

/**
 * Writes the customer's review of a product, or changes the one they have.
 * The user row is locked first, so two forms sent at once give one review
 * that the second form changes. A review the shop has hidden stays hidden.
 */
export function saveReview(
  userId: number,
  { productId, ...fields }: ReviewInput,
  now: Date,
): Promise<SaveReviewResult> {
  return withTransaction(async (tx): Promise<SaveReviewResult> => {
    await lockUser(tx, userId);
    const [review] = await tx
      .select({ id: reviews.id, createdAt: reviews.createdAt })
      .from(reviews)
      .where(and(eq(reviews.userId, userId), eq(reviews.productId, productId)));
    if (review) {
      if (!canEditReview(review.createdAt.getTime(), now.getTime())) {
        return { ok: false, reason: "too_old" };
      }
      await tx
        .update(reviews)
        .set({ ...fields, updatedAt: now })
        .where(eq(reviews.id, review.id));
    } else {
      const orderId = await findReceivedOrder(userId, productId, tx);
      if (orderId === null) return { ok: false, reason: "not_received" };
      // Before the insert, whose foreign key takes a shared lock on the
      // product: two customers would wait for each other's.
      await lockProduct(tx, productId);
      await tx.insert(reviews).values({
        ...fields,
        productId,
        userId,
        orderId,
        createdAt: now,
        updatedAt: now,
      });
    }
    await refreshRating(tx, productId, now);
    return { ok: true, created: !review };
  }, ORDER_TX);
}

const lockProduct = (tx: Tx, productId: number) =>
  tx
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, productId))
    .for("update");

/**
 * Computes `rating_avg` and `rating_count` again from the published reviews
 * (PLAN 6.9). Call it after every change of a review, in a READ COMMITTED
 * transaction (`ORDER_TX`): with the product locked, the reviews other
 * customers have just written count too. The caller refreshes
 * `productTag(productId)` once it is committed.
 */
export async function refreshRating(
  tx: Tx,
  productId: number,
  now: Date,
): Promise<void> {
  await lockProduct(tx, productId);
  const [rating] = await tx
    .select({ average: avg(reviews.rating), total: count() })
    .from(reviews)
    .where(
      and(eq(reviews.productId, productId), eq(reviews.status, "published")),
    );
  await tx
    .update(products)
    .set({
      // MySQL rounds to the one decimal of the column.
      ratingAvg: Number(rating?.average ?? 0),
      ratingCount: rating?.total ?? 0,
      updatedAt: now,
    })
    .where(eq(products.id, productId));
}
