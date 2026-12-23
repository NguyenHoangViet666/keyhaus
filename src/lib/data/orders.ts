import "server-only";

import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db/client";
import { orderEvents, orderItems, orders, products } from "@/lib/db/schema";
import { isRefundDue } from "@/lib/domain/payments";
import { publishAfterResponse } from "@/lib/orders/publish";
import { settleDueOrders } from "@/lib/orders/settlement";

import type { ImageDTO } from "./catalog-types";
import type { OrderDTO, OrderSummaryDTO } from "./order-types";
import { groupBy, selectImages, toImage } from "./product-cards";

/**
 * A customer's orders (PLAN 8.2). Every query filters by the user, so an
 * order of somebody else reads like one that does not exist (PLAN 13).
 * Never cached.
 */

/**
 * Deadlines first: an unpaid order past its 15 minutes is cancelled, one
 * delivered 7 days ago is closed (PLAN 6.5, 6.11). Pages call this right
 * before they read the customer's orders.
 */
export async function settleBeforeReading(
  userId: number,
  now: Date,
): Promise<void> {
  const { effects } = await settleDueOrders(now, { userId });
  publishAfterResponse(effects);
}

export const ORDERS_PER_PAGE = 10;

export type OrderPage = {
  orders: OrderSummaryDTO[];
  total: number;
  page: number;
  pageCount: number;
};

/** Newest first. A page number past the end shows the last page. */
export async function listOrders(
  userId: number,
  {
    page = 1,
    perPage = ORDERS_PER_PAGE,
  }: { page?: number; perPage?: number } = {},
): Promise<OrderPage> {
  const [counted] = await db
    .select({ total: count() })
    .from(orders)
    .where(eq(orders.userId, userId));
  const total = counted?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, page), pageCount);
  const rows = await db
    .select({
      id: orders.id,
      code: orders.code,
      status: orders.status,
      paymentStatus: orders.paymentStatus,
      placedAt: orders.placedAt,
      total: orders.total,
    })
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.placedAt), desc(orders.id))
    .limit(perPage)
    .offset((current - 1) * perPage);
  const items =
    rows.length === 0
      ? []
      : await db
          .select({
            orderId: orderItems.orderId,
            variantId: orderItems.variantId,
            productId: orderItems.productId,
            productName: orderItems.productName,
            imageUrl: orderItems.imageUrl,
            quantity: orderItems.quantity,
          })
          .from(orderItems)
          .where(
            inArray(
              orderItems.orderId,
              rows.map((row) => row.id),
            ),
          )
          .orderBy(asc(orderItems.id));
  const itemsOf = groupBy(items, (item) => item.orderId);
  const imageOf = await orderImages(items);

  return {
    total,
    page: current,
    pageCount,
    orders: rows.map((row) => {
      const own = itemsOf.get(row.id) ?? [];
      const [first] = own;
      return {
        code: row.code,
        status: row.status,
        placedAt: row.placedAt.getTime(),
        total: row.total,
        units: own.reduce((sum, item) => sum + item.quantity, 0),
        firstItem: first?.productName ?? "",
        // A flash sale can split one variant into two lines.
        otherItems:
          Math.max(1, new Set(own.map((item) => item.variantId)).size) - 1,
        image: first ? imageOf(first) : null,
        refundDue: isRefundDue(row),
      };
    }),
  };
}

/**
 * The picture an item was sold with. Its size comes from the product's
 * pictures; a picture deleted since then falls back to the current first one.
 */
async function orderImages(
  items: ReadonlyArray<{ productId: number }>,
): Promise<
  (item: {
    productId: number;
    productName: string;
    imageUrl: string | null;
  }) => ImageDTO | null
> {
  const images = groupBy(
    await selectImages([...new Set(items.map((item) => item.productId))]),
    (image) => image.productId,
  );
  return (item) => {
    const photos = images.get(item.productId) ?? [];
    const photo =
      photos.find((image) => image.url === item.imageUrl) ?? photos[0];
    return photo ? toImage(photo) : null;
  };
}

/** One order of this customer with its goods and timeline, or null. */
export async function getOrder(
  userId: number,
  code: string,
): Promise<OrderDTO | null> {
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.userId, userId), eq(orders.code, code)));
  if (!order) return null;
  const [items, events] = await Promise.all([
    db
      .select({
        item: orderItems,
        slug: products.slug,
        listed: sql<number>`${products.status} = 'active'`,
      })
      .from(orderItems)
      .innerJoin(products, eq(products.id, orderItems.productId))
      .where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.id)),
    db
      .select()
      .from(orderEvents)
      .where(eq(orderEvents.orderId, order.id))
      .orderBy(asc(orderEvents.createdAt), asc(orderEvents.id)),
  ]);
  const imageOf = await orderImages(items.map((row) => row.item));
  return {
    code: order.code,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    paidAt: order.paidAt?.getTime() ?? null,
    paymentExpiresAt: order.paymentExpiresAt?.getTime() ?? null,
    subtotal: order.subtotal,
    discountTotal: order.discountTotal,
    couponCode: order.couponCode,
    pointsUsed: order.pointsUsed,
    pointsDiscount: order.pointsDiscount,
    shippingFee: order.shippingFee,
    total: order.total,
    pointsEarned: order.pointsEarned,
    ship: {
      name: order.shipName,
      phone: order.shipPhone,
      provinceName: order.shipProvinceName,
      ward: order.shipWard,
      street: order.shipStreet,
    },
    note: order.note,
    trackingCode: order.trackingCode,
    carrier: order.carrier,
    cancelledReason: order.cancelledReason,
    placedAt: order.placedAt.getTime(),
    items: items.map(({ item, slug, listed }) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      variantName: item.variantName,
      sku: item.sku,
      slug: listed ? slug : null,
      image: imageOf(item),
      unitPrice: item.unitPrice,
      originalPrice: item.originalPrice,
      flashSale: item.flashSaleItemId !== null,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
    })),
    events: events.map((event) => ({
      id: event.id,
      status: event.fromStatus === event.toStatus ? null : event.toStatus,
      note: event.note,
      at: event.createdAt.getTime(),
    })),
  };
}

/** Variants and units of an order, for "Mua lại". null: not this customer's. */
export async function listGoods(userId: number, code: string) {
  const rows = await db
    .select({
      variantId: orderItems.variantId,
      productName: orderItems.productName,
      variantName: orderItems.variantName,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(eq(orders.userId, userId), eq(orders.code, code)))
    .orderBy(asc(orderItems.id));
  if (rows.length === 0) return null;
  const goods = new Map<number, (typeof rows)[number]>();
  for (const row of rows) {
    const known = goods.get(row.variantId);
    if (known) known.quantity += row.quantity;
    else goods.set(row.variantId, { ...row });
  }
  return [...goods.values()];
}
