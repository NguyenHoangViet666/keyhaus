import "server-only";

import { and, count, desc, eq, isNull } from "drizzle-orm";
import { io } from "next/cache";
import { cache } from "react";

import {
  currentCartOwner,
  readCartToken,
  readCouponCode,
} from "@/lib/cart/cookies";
import { ownedBy, type CartOwner } from "@/lib/cart/service";
import { db } from "@/lib/db/client";
import {
  cartItems,
  carts,
  couponRedemptions,
  coupons,
  products,
  variants,
} from "@/lib/db/schema";
import type { DbOrTx } from "@/lib/db/tx";
import {
  lineProblem,
  lineProblemMessage,
  priceChangeMessage,
} from "@/lib/domain/cart";
import type { CouponTerms } from "@/lib/domain/coupon";
import {
  computeOrderTotals,
  priceItem,
  type OrderItemInput,
  type OrderTotals,
} from "@/lib/domain/pricing";
import {
  amountToFreeShipping,
  type ShippingRoute,
} from "@/lib/domain/shipping";
import { stockInfo } from "@/lib/domain/stock";

import { EMPTY_CART, type CartLineDTO, type CartView } from "./cart-types";
import {
  groupBy,
  selectFlashOffers,
  selectImages,
  toImage,
} from "./product-cards";

/**
 * Reading the cart (PLAN 6.10). Never cached: price, stock and status are
 * checked again each time the cart is opened.
 */

/** The coupon and how often this customer used it; a guest counts as 0. */
export async function findCoupon(
  code: string,
  userId: number | null,
  executor: DbOrTx = db,
): Promise<{
  id: number | null;
  terms: CouponTerms | null;
  usedByUser: number;
}> {
  const [row] = await executor
    .select()
    .from(coupons)
    .where(eq(coupons.code, code));
  if (!row) return { id: null, terms: null, usedByUser: 0 };
  let usedByUser = 0;
  if (userId !== null) {
    const [uses] = await executor
      .select({ total: count() })
      .from(couponRedemptions)
      .where(
        and(
          eq(couponRedemptions.couponId, row.id),
          eq(couponRedemptions.userId, userId),
          isNull(couponRedemptions.revertedAt),
        ),
      );
    usedByUser = uses?.total ?? 0;
  }
  return {
    id: row.id,
    terms: {
      code: row.code,
      type: row.type,
      value: row.value,
      maxDiscount: row.maxDiscount,
      minSubtotal: row.minSubtotal,
      startsAt: row.startsAt.getTime(),
      endsAt: row.endsAt.getTime(),
      usageLimit: row.usageLimit,
      perUserLimit: row.perUserLimit,
      usedCount: row.usedCount,
      isActive: row.isActive,
      appliesToFlashSale: row.appliesToFlashSale,
    },
    usedByUser,
  };
}

export type CartReadOptions = {
  couponCode: string | null;
  now: Date;
  /** Known at the checkout only. */
  points?: { requested: number; balance: number } | null;
  route?: ShippingRoute | null;
};

/** The cart of `owner` at `now`, with the totals a coupon code would give. */
export async function readCart(
  owner: CartOwner,
  options: CartReadOptions,
): Promise<CartView> {
  return (await readCartTotals(owner, options))?.cart ?? EMPTY_CART;
}

/** The same read for the checkout, which also needs the raw totals. */
export async function readCartTotals(
  owner: CartOwner,
  { couponCode, now, points = null, route = null }: CartReadOptions,
): Promise<{ cart: CartView; totals: OrderTotals } | null> {
  const rows = await db
    .select({
      variantId: cartItems.variantId,
      quantity: cartItems.quantity,
      priceSeen: cartItems.priceSeen,
      variantName: variants.name,
      sku: variants.sku,
      price: variants.price,
      compareAtPrice: variants.compareAtPrice,
      stock: variants.stock,
      weightG: variants.weightG,
      imageId: variants.imageId,
      variantActive: variants.isActive,
      productId: products.id,
      productName: products.name,
      slug: products.slug,
      status: products.status,
    })
    .from(cartItems)
    .innerJoin(carts, eq(carts.id, cartItems.cartId))
    .innerJoin(variants, eq(variants.id, cartItems.variantId))
    .innerJoin(products, eq(products.id, variants.productId))
    .where(ownedBy(owner))
    .orderBy(desc(cartItems.id));
  if (rows.length === 0) return null;

  const [offers, images, coupon] = await Promise.all([
    selectFlashOffers(
      rows.map((row) => row.variantId),
      now,
    ),
    selectImages([...new Set(rows.map((row) => row.productId))]),
    couponCode === null
      ? null
      : findCoupon(couponCode, "userId" in owner ? owner.userId : null),
  ]);
  const imagesOf = groupBy(images, (image) => image.productId);

  const orderable: OrderItemInput[] = [];
  const lines = rows.map((row): CartLineDTO => {
    const { variantId, quantity, stock } = row;
    const onSale = row.variantActive && row.status === "active";
    const item: OrderItemInput = {
      variantId,
      quantity,
      price: row.price,
      compareAtPrice: row.compareAtPrice,
      weightG: row.weightG,
      offer: offers.get(variantId) ?? null,
    };
    const prices = priceItem(item, now.getTime());
    const problem = lineProblem({ onSale, stock, quantity });
    if (problem === null) orderable.push(item);

    const current = prices[0]?.unitPrice ?? row.price;
    const changed =
      onSale && row.priceSeen !== null && row.priceSeen !== current;
    const photos = imagesOf.get(row.productId) ?? [];
    const photo = photos.find((image) => image.id === row.imageId) ?? photos[0];
    return {
      variantId,
      productName: row.productName,
      variantName: row.variantName,
      sku: row.sku,
      slug: row.status === "active" ? row.slug : null,
      image: photo ? toImage(photo) : null,
      quantity,
      maxQuantity: onSale ? stockInfo(stock).maxQuantity : 0,
      prices: prices.map((price) => ({
        quantity: price.quantity,
        unitPrice: price.unitPrice,
        originalPrice: price.originalPrice,
        flashSale: price.flashSaleItemId !== null,
      })),
      lineTotal:
        problem === null
          ? prices.reduce((sum, price) => sum + price.lineTotal, 0)
          : null,
      problem: problem && {
        code: problem,
        message: lineProblemMessage(problem, stock),
      },
      priceChange:
        changed && row.priceSeen !== null
          ? priceChangeMessage(row.priceSeen, current)
          : null,
    };
  });

  const totals = computeOrderTotals({
    items: orderable,
    now: now.getTime(),
    coupon,
    points,
    route,
  });
  const couponWarning = totals.warnings.find(
    (warning) =>
      warning.code === "coupon_rejected" ||
      warning.code === "coupon_not_needed",
  );
  const cart: CartView = {
    lines,
    units: rows.reduce((sum, row) => sum + row.quantity, 0),
    blockedLines: lines.length - orderable.length,
    coupon:
      couponCode === null
        ? null
        : {
            code: couponCode,
            applied: totals.couponApplied,
            ...(couponWarning?.code === "coupon_not_needed" && {
              notNeeded: true as const,
            }),
            message: couponWarning?.message ?? null,
          },
    subtotal: totals.subtotal,
    couponDiscount: totals.couponDiscount,
    shippingFee: totals.shippingFee,
    total: totals.total,
    toFreeShipping:
      totals.shippingFee === 0 ? 0 : amountToFreeShipping(totals.afterCoupon),
    pointsEarned: totals.pointsEarned,
  };
  return { cart, totals };
}

/**
 * What this customer put in before signing in and the cart had no room for
 * (PLAN 5.4): it waits in the guest cart of this browser, newest first.
 */
export const getLeftOver = cache(async (): Promise<CartLineDTO[]> => {
  const owner = await currentCartOwner();
  const guestToken = await readCartToken();
  if (!owner || !("userId" in owner) || !guestToken) return [];
  await io();
  const options = { couponCode: null, now: new Date() };
  return (await readCart({ guestToken }, options)).lines;
});

/**
 * The cart of this request. Reads cookies, so Server Components render it
 * behind <Suspense>; `cache` shares one read between the header and the page.
 */
export const getCart = cache(async (): Promise<CartView> => {
  const owner = await currentCartOwner();
  if (!owner) return EMPTY_CART;
  const couponCode = await readCouponCode();
  // Flash sales and coupons depend on the clock: never in a prerender.
  await io();
  return readCart(owner, { couponCode, now: new Date() });
});
