import "server-only";

import { and, asc, count, desc, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db/client";
import {
  orderItems,
  orders,
  pointLedger,
  productQuestions,
  returnItems,
  returnRequests,
  reviews,
} from "@/lib/db/schema";
import type { DbOrTx } from "@/lib/db/tx";
import {
  returnableLines,
  returnDeadline,
  returnRefusal,
} from "@/lib/domain/returns";
import { canEditReview } from "@/lib/domain/reviews";
import { clampPage } from "@/lib/ui/pagination";

import type {
  OwnQuestionDTO,
  OwnReviewDTO,
  PageOf,
  PointChangeDTO,
  ReturnDTO,
  ReturnOptionsDTO,
} from "./after-sales-types";
import { groupBy } from "./product-cards";

/**
 * What a customer wrote, asked and sent back (PLAN 5.6, 8.2). Every query
 * filters by the user, so what belongs to somebody else reads like something
 * that does not exist (PLAN 13). Never cached.
 */

// ---- reviews ----------------------------------------------------------------

/**
 * The customer's newest delivered order with this product: what gives the
 * right to a review (PLAN 6.9). null: nothing received yet.
 */
export async function findReceivedOrder(
  userId: number,
  productId: number,
  executor: DbOrTx = db,
): Promise<number | null> {
  const [order] = await executor
    .select({ id: orders.id })
    .from(orders)
    .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
    .where(
      and(
        eq(orders.userId, userId),
        inArray(orders.status, ["delivered", "completed"]),
        eq(orderItems.productId, productId),
      ),
    )
    .orderBy(desc(orders.placedAt), desc(orders.id))
    .limit(1);
  return order?.id ?? null;
}

/** The customer's reviews of these products, by product id. */
export async function getOwnReviews(
  userId: number,
  productIds: ReadonlyArray<number>,
  now: Date,
): Promise<Map<number, OwnReviewDTO>> {
  if (productIds.length === 0) return new Map();
  const rows = await db
    .select()
    .from(reviews)
    .where(
      and(
        eq(reviews.userId, userId),
        inArray(reviews.productId, [...productIds]),
      ),
    );
  return new Map(
    rows.map((row) => [
      row.productId,
      {
        rating: row.rating,
        title: row.title,
        body: row.body,
        createdAt: row.createdAt.getTime(),
        editable: canEditReview(row.createdAt.getTime(), now.getTime()),
        hidden: row.status === "hidden",
      },
    ]),
  );
}

/**
 * The review box of a product page. null for everybody who has not received
 * the product: they do not see a form at all (PLAN 9, Phase 7).
 */
export async function getReviewBox(
  userId: number,
  productId: number,
  now: Date,
): Promise<{ review: OwnReviewDTO | null } | null> {
  const review = (await getOwnReviews(userId, [productId], now)).get(productId);
  if (review) return { review };
  const received = await findReceivedOrder(userId, productId);
  return received === null ? null : { review: null };
}

// ---- questions --------------------------------------------------------------

/** The customer's questions about a product that wait for an answer. */
export async function listWaitingQuestions(
  userId: number,
  productId: number,
): Promise<OwnQuestionDTO[]> {
  const rows = await db
    .select({
      id: productQuestions.id,
      question: productQuestions.question,
      askedAt: productQuestions.createdAt,
    })
    .from(productQuestions)
    .where(
      and(
        eq(productQuestions.userId, userId),
        eq(productQuestions.productId, productId),
        eq(productQuestions.status, "pending"),
      ),
    )
    .orderBy(desc(productQuestions.createdAt), desc(productQuestions.id))
    .limit(10);
  return rows.map((row) => ({ ...row, askedAt: row.askedAt.getTime() }));
}

// ---- returns ----------------------------------------------------------------

/** Units of an order that are in a return request, one row per entry. */
export const selectReturnedUnits = (orderId: number, executor: DbOrTx = db) =>
  executor
    .select({
      orderItemId: returnItems.orderItemId,
      quantity: returnItems.quantity,
      status: returnRequests.status,
    })
    .from(returnItems)
    .innerJoin(
      returnRequests,
      eq(returnRequests.id, returnItems.returnRequestId),
    )
    .where(eq(returnRequests.orderId, orderId));

/** What can be returned of an order. null: not an order of this customer. */
export async function getReturnOptions(
  userId: number,
  code: string,
  now: Date,
): Promise<ReturnOptionsDTO | null> {
  const [order] = await db
    .select({
      id: orders.id,
      status: orders.status,
      deliveredAt: orders.deliveredAt,
    })
    .from(orders)
    .where(and(eq(orders.userId, userId), eq(orders.code, code)));
  if (!order) return null;
  const [bought, returned] = await Promise.all([
    db
      .select({ id: orderItems.id, quantity: orderItems.quantity })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.id)),
    selectReturnedUnits(order.id),
  ]);
  const deliveredAt = order.deliveredAt?.getTime() ?? null;
  return {
    refusal: returnRefusal(
      { status: order.status, deliveredAt },
      now.getTime(),
    ),
    deadline: deliveredAt === null ? null : returnDeadline(deliveredAt),
    lines: returnableLines(bought, returned),
  };
}

export const RETURNS_PER_PAGE = 10;

/** Newest first; only those of one order when `orderCode` is given. */
export async function listReturns(
  userId: number,
  { page = 1, orderCode }: { page?: number; orderCode?: string } = {},
): Promise<PageOf<ReturnDTO>> {
  const own = and(
    eq(returnRequests.userId, userId),
    orderCode === undefined ? undefined : eq(orders.code, orderCode),
  );
  const [counted] = await db
    .select({ total: count() })
    .from(returnRequests)
    .innerJoin(orders, eq(orders.id, returnRequests.orderId))
    .where(own);
  const total = counted?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / RETURNS_PER_PAGE));
  const current = clampPage(page, pageCount);
  const rows = await db
    .select({ request: returnRequests, orderCode: orders.code })
    .from(returnRequests)
    .innerJoin(orders, eq(orders.id, returnRequests.orderId))
    .where(own)
    .orderBy(desc(returnRequests.createdAt), desc(returnRequests.id))
    .limit(RETURNS_PER_PAGE)
    .offset((current - 1) * RETURNS_PER_PAGE);
  const lines =
    rows.length === 0
      ? []
      : await db
          .select({
            requestId: returnItems.returnRequestId,
            id: returnItems.id,
            productName: orderItems.productName,
            variantName: orderItems.variantName,
            quantity: returnItems.quantity,
          })
          .from(returnItems)
          .innerJoin(orderItems, eq(orderItems.id, returnItems.orderItemId))
          .where(
            inArray(
              returnItems.returnRequestId,
              rows.map((row) => row.request.id),
            ),
          )
          .orderBy(asc(returnItems.id));
  const linesOf = groupBy(lines, (line) => line.requestId);

  return {
    total,
    page: current,
    pageCount,
    items: rows.map(({ request, orderCode: code }) => ({
      code: request.code,
      orderCode: code,
      status: request.status,
      reason: request.reason,
      note: request.note,
      requestedAt: request.createdAt.getTime(),
      refundAmount: request.status === "refunded" ? request.refundAmount : null,
      rejection: request.status === "rejected" ? request.adminNote : null,
      instructions: request.status === "approved" ? request.adminNote : null,
      items: (linesOf.get(request.id) ?? []).map(
        ({ id, productName, variantName, quantity }) => ({
          id,
          productName,
          variantName,
          quantity,
        }),
      ),
    })),
  };
}

// ---- points -----------------------------------------------------------------

export const POINT_CHANGES_PER_PAGE = 20;

/** The points ledger of a customer, newest first (PLAN 6.4). */
export async function listPointChanges(
  userId: number,
  { page = 1 }: { page?: number } = {},
): Promise<PageOf<PointChangeDTO>> {
  const [counted] = await db
    .select({ total: count() })
    .from(pointLedger)
    .where(eq(pointLedger.userId, userId));
  const total = counted?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / POINT_CHANGES_PER_PAGE));
  const current = clampPage(page, pageCount);
  const rows = await db
    .select({
      id: pointLedger.id,
      at: pointLedger.createdAt,
      delta: pointLedger.delta,
      balanceAfter: pointLedger.balanceAfter,
      reason: pointLedger.reason,
      note: pointLedger.note,
      orderCode: orders.code,
    })
    .from(pointLedger)
    .leftJoin(
      orders,
      and(eq(orders.id, pointLedger.orderId), eq(orders.userId, userId)),
    )
    .where(eq(pointLedger.userId, userId))
    .orderBy(desc(pointLedger.createdAt), desc(pointLedger.id))
    .limit(POINT_CHANGES_PER_PAGE)
    .offset((current - 1) * POINT_CHANGES_PER_PAGE);
  return {
    total,
    page: current,
    pageCount,
    items: rows.map((row) => ({ ...row, at: row.at.getTime() })),
  };
}
