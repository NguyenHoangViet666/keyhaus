import "server-only";

import { randomBytes } from "node:crypto";

import { and, eq, gte, inArray, sql } from "drizzle-orm";

import { findCoupon } from "@/lib/data/cart";
import {
  groupBy,
  selectFlashOffers,
  selectImages,
} from "@/lib/data/product-cards";
import { isDuplicateKeyError } from "@/lib/db/retry";
import {
  addresses,
  cartItems,
  carts,
  couponRedemptions,
  coupons,
  flashSaleItems,
  inventoryMovements,
  orderEvents,
  orderItems,
  orders,
  payments,
  pointLedger,
  products,
  users,
  variants,
} from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import { lineProblem } from "@/lib/domain/cart";
import type { PaymentMethod } from "@/lib/domain/enums";
import { formatVnd } from "@/lib/domain/money";
import { orderCode } from "@/lib/domain/order-code";
import { initialStatus, PAYMENT_WINDOW_MS } from "@/lib/domain/order-status";
import { lineRefusalMessage, sumUnits } from "@/lib/domain/orders";
import { paymentTxnRef } from "@/lib/domain/payments";
import { computeOrderTotals, type OrderItemInput } from "@/lib/domain/pricing";
import { baseShippingFee } from "@/lib/domain/shipping";
import { getEnv } from "@/lib/env";
import { getProvince } from "@/lib/geo/provinces";
import { orderConfirmationEmail } from "@/lib/mail/order-templates";
import type { PaymentStart } from "@/lib/payments/start";
import { vnpayConfig } from "@/lib/payments/vnpay";

import { NO_EFFECTS, type OrderEffects } from "./effects";
import { lockUser, lockVariants, ORDER_TX } from "./locks";
import { queueOrderMail } from "./mails";
import { quoteFingerprint } from "./quote";

/**
 * Placing an order (PLAN 6.2, 6.7). One transaction reads everything again,
 * computes the totals with the function the pages use, compares them with
 * what the customer saw, then takes stock, flash-sale units, the coupon use
 * and the points. Any refusal rolls all of it back.
 */

export type PlaceOrderInput = {
  userId: number;
  /** From the form: the same form sent twice gives one order. */
  idempotencyKey: string;
  /** Fingerprint of the checkout page the customer agreed to. */
  quote: string;
  addressId: number;
  paymentMethod: PaymentMethod;
  points: number;
  couponCode: string | null;
  note: string | null;
};

export type RefusalReason =
  | "empty_cart"
  | "address"
  /** A line is sold out, short of stock or no longer sold. */
  | "stock"
  | "coupon"
  | "points"
  /** Prices, shipping or the address are not what the page showed. */
  | "changed";

export type PlacedOrder = {
  id: number;
  code: string;
  paymentMethod: PaymentMethod;
  /**
   * Where to pay a new VNPay order. null for COD, and when the form had been
   * sent before: the order may have moved on, its result page knows.
   */
  payment: PaymentStart | null;
};

export type PlaceOrderResult =
  | {
      ok: true;
      order: PlacedOrder;
      /** The form had been sent before: nothing new was written. */
      repeated: boolean;
      effects: OrderEffects;
    }
  | { ok: false; reason: RefusalReason; message: string };

/** Thrown inside the transaction so that everything is rolled back. */
class Refusal extends Error {
  constructor(
    readonly reason: RefusalReason,
    message: string,
  ) {
    super(message);
    this.name = "Refusal";
  }
}

const CHANGED = "Xem lại tóm tắt đơn rồi bấm Đặt hàng lần nữa.";

export async function placeOrder(
  input: PlaceOrderInput,
  now: Date,
): Promise<PlaceOrderResult> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await withTransaction((tx) => place(tx, input, now), ORDER_TX);
    } catch (error) {
      if (error instanceof Refusal) {
        return { ok: false, reason: error.reason, message: error.message };
      }
      // Another order got the same random code: draw a new one.
      if (attempt < 2 && isDuplicateKeyError(error)) continue;
      throw error;
    }
  }
}

/** The order this form already placed, if any. */
async function findByKey(
  tx: Tx,
  { userId, idempotencyKey }: PlaceOrderInput,
): Promise<PlacedOrder | null> {
  const [order] = await tx
    .select({
      id: orders.id,
      code: orders.code,
      paymentMethod: orders.paymentMethod,
    })
    .from(orders)
    .where(
      and(eq(orders.userId, userId), eq(orders.idempotencyKey, idempotencyKey)),
    );
  return order ? { ...order, payment: null } : null;
}

async function place(
  tx: Tx,
  input: PlaceOrderInput,
  now: Date,
): Promise<PlaceOrderResult> {
  const { userId } = input;

  // ---- read, with the rows that decide locked --------------------------
  const user = await lockUser(tx, userId);
  const earlier = await findByKey(tx, input);
  if (earlier) {
    return { ok: true, order: earlier, repeated: true, effects: NO_EFFECTS };
  }

  const [address] = await tx
    .select()
    .from(addresses)
    .where(and(eq(addresses.id, input.addressId), eq(addresses.userId, userId)))
    .for("share");
  if (!address) {
    throw new Refusal("address", "Chọn địa chỉ nhận hàng trước khi đặt.");
  }

  const [cart] = await tx
    .select({ id: carts.id })
    .from(carts)
    .where(eq(carts.userId, userId))
    .for("update");
  const cartLines = cart
    ? await tx
        .select({
          variantId: cartItems.variantId,
          quantity: cartItems.quantity,
        })
        .from(cartItems)
        .where(eq(cartItems.cartId, cart.id))
        .for("update")
    : [];
  if (!cart || cartLines.length === 0) {
    throw new Refusal("empty_cart", "Giỏ hàng đang trống.");
  }

  const variantRows = await lockVariants(
    tx,
    cartLines.map((line) => line.variantId),
  );
  const variantById = new Map(variantRows.map((row) => [row.id, row]));
  const productRows = await tx
    .select({
      id: products.id,
      name: products.name,
      status: products.status,
    })
    .from(products)
    .where(
      inArray(products.id, [
        ...new Set(variantRows.map((row) => row.productId)),
      ]),
    );
  const productById = new Map(productRows.map((row) => [row.id, row]));
  /** Foreign keys guarantee both rows. */
  const goodsOf = (variantId: number) => {
    const variant = variantById.get(variantId);
    const product = variant && productById.get(variant.productId);
    if (!product) throw new Error(`variant ${variantId} has no product`);
    return { variant, product };
  };

  const refuseLine = (
    problem: NonNullable<ReturnType<typeof lineProblem>>,
    variantId: number,
  ): string => {
    const { variant, product } = goodsOf(variantId);
    return lineRefusalMessage(problem, {
      productName: product.name,
      variantName: variant.name,
      stock: variant.stock,
    });
  };
  const problems = cartLines.flatMap(({ variantId, quantity }) => {
    const { variant, product } = goodsOf(variantId);
    const problem = lineProblem({
      onSale: variant.isActive && product.status === "active",
      stock: variant.stock,
      quantity,
    });
    return problem ? [refuseLine(problem, variantId)] : [];
  });
  if (problems.length > 0) {
    throw new Refusal("stock", `${problems.join(". ")}.`);
  }

  const variantIds = variantRows.map((row) => row.id);
  // `sold` only changes with the variant locked, so this is the last word.
  const offers = await selectFlashOffers(variantIds, now, tx);
  const coupon =
    input.couponCode === null
      ? null
      : await findCoupon(input.couponCode, userId, tx);

  // ---- compute, and compare with what the customer saw ------------------
  const items = cartLines.map(({ variantId, quantity }): OrderItemInput => {
    const { variant } = goodsOf(variantId);
    return {
      variantId,
      quantity,
      price: variant.price,
      compareAtPrice: variant.compareAtPrice,
      weightG: variant.weightG,
      offer: offers.get(variantId) ?? null,
    };
  });
  const route = {
    provinceCode: address.provinceCode,
    warehouseProvinceCode: getEnv().WAREHOUSE_PROVINCE_CODE,
  };
  const totals = computeOrderTotals({
    items,
    now: now.getTime(),
    coupon,
    points: { requested: input.points, balance: user.pointsBalance },
    route,
  });
  const newTotal = `Tổng mới là ${formatVnd(totals.total)}.`;
  if (quoteFingerprint(totals, input.couponCode, address) !== input.quote) {
    for (const warning of totals.warnings) {
      if (warning.code === "coupon_rejected") {
        throw new Refusal(
          "coupon",
          `${warning.message}. ${newTotal} ${CHANGED}`,
        );
      }
      if (warning.code === "points_adjusted") {
        throw new Refusal(
          "points",
          `${warning.message}. ${newTotal} ${CHANGED}`,
        );
      }
    }
    throw new Refusal(
      "changed",
      `Giá, khuyến mãi hoặc địa chỉ vừa thay đổi so với lúc bạn xem. ${newTotal} ${CHANGED}`,
    );
  }

  // ---- take what the order needs ----------------------------------------
  const units = sumUnits(
    totals.lines.map((line) => ({
      id: line.variantId,
      quantity: line.quantity,
    })),
  );
  for (const { id, quantity } of units) {
    const [updated] = await tx
      .update(variants)
      .set({ stock: sql`${variants.stock} - ${quantity}`, updatedAt: now })
      .where(
        and(
          eq(variants.id, id),
          gte(variants.stock, quantity),
          eq(variants.isActive, true),
        ),
      );
    if (updated.affectedRows === 0) {
      throw new Refusal("stock", `${refuseLine("not_enough", id)}.`);
    }
  }
  const flashUnits = sumUnits(
    totals.lines.map((line) => ({
      id: line.flashSaleItemId,
      quantity: line.quantity,
    })),
  );
  for (const { id, quantity } of flashUnits) {
    const [updated] = await tx
      .update(flashSaleItems)
      .set({ sold: sql`${flashSaleItems.sold} + ${quantity}`, updatedAt: now })
      .where(
        and(
          eq(flashSaleItems.id, id),
          sql`${flashSaleItems.sold} + ${quantity} <= ${flashSaleItems.quota}`,
        ),
      );
    if (updated.affectedRows === 0) {
      throw new Refusal(
        "changed",
        `Suất flash sale vừa hết nên giá đã thay đổi. ${CHANGED}`,
      );
    }
  }
  const couponUsed = totals.couponApplied ? (coupon?.terms ?? null) : null;
  if (couponUsed) {
    const [updated] = await tx
      .update(coupons)
      .set({ usedCount: sql`${coupons.usedCount} + 1`, updatedAt: now })
      .where(
        and(
          eq(coupons.code, couponUsed.code),
          sql`(${coupons.usageLimit} IS NULL OR ${coupons.usedCount} < ${coupons.usageLimit})`,
        ),
      );
    if (updated.affectedRows === 0) {
      throw new Refusal("coupon", `Mã đã hết lượt sử dụng. ${CHANGED}`);
    }
  }
  if (totals.pointsUsed > 0) {
    const [updated] = await tx
      .update(users)
      .set({
        pointsBalance: sql`${users.pointsBalance} - ${totals.pointsUsed}`,
        updatedAt: now,
      })
      .where(
        and(eq(users.id, userId), gte(users.pointsBalance, totals.pointsUsed)),
      );
    if (updated.affectedRows === 0) {
      throw new Refusal("points", `Số điểm vừa thay đổi. ${CHANGED}`);
    }
  }

  // ---- write the order ---------------------------------------------------
  const status = initialStatus(input.paymentMethod);
  const online = input.paymentMethod === "vnpay";
  const code = orderCode(now, randomBytes(5));
  const expiresAt = online ? new Date(now.getTime() + PAYMENT_WINDOW_MS) : null;
  const [inserted] = await tx
    .insert(orders)
    .values({
      code,
      userId,
      status,
      paymentMethod: input.paymentMethod,
      paymentExpiresAt: expiresAt,
      subtotal: totals.subtotal,
      discountTotal: totals.couponDiscount,
      pointsUsed: totals.pointsUsed,
      pointsDiscount: totals.pointsDiscount,
      shippingFee: totals.shippingFee ?? 0,
      total: totals.total,
      pointsEarned: totals.pointsEarned,
      couponCode: couponUsed?.code ?? null,
      shipName: address.recipientName,
      shipPhone: address.phone,
      shipProvinceCode: address.provinceCode,
      shipProvinceName: getProvince(address.provinceCode).name,
      shipWard: address.ward,
      shipStreet: address.street,
      note: input.note,
      idempotencyKey: input.idempotencyKey,
      placedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .$returningId();
  const [order] = await tx
    .select()
    .from(orders)
    .where(eq(orders.id, inserted?.id ?? 0));
  if (!order) throw new Error("the order vanished after it was inserted");

  const productIds = productRows.map((row) => row.id);
  const imagesOf = groupBy(
    await selectImages(productIds, tx),
    (image) => image.productId,
  );
  const itemRows = totals.lines.map((line) => {
    const { variant, product } = goodsOf(line.variantId);
    const photos = imagesOf.get(product.id) ?? [];
    const photo =
      photos.find((image) => image.id === variant.imageId) ?? photos[0];
    return {
      orderId: order.id,
      variantId: line.variantId,
      productId: product.id,
      productName: product.name,
      variantName: variant.name,
      sku: variant.sku,
      imageUrl: photo?.url ?? null,
      unitPrice: line.unitPrice,
      originalPrice: line.regularPrice,
      flashSaleItemId: line.flashSaleItemId,
      quantity: line.quantity,
      lineTotal: line.lineTotal,
      createdAt: now,
      updatedAt: now,
    };
  });
  await tx.insert(orderItems).values(itemRows);
  await tx.insert(orderEvents).values({
    orderId: order.id,
    fromStatus: null,
    toStatus: status,
    note: online
      ? "Đặt hàng, chờ thanh toán VNPay"
      : "Đặt hàng, thanh toán khi nhận hàng",
    actorId: null,
    createdAt: now,
  });
  await tx.insert(inventoryMovements).values(
    units.map(({ id, quantity }) => ({
      variantId: id,
      delta: -quantity,
      reason: "order" as const,
      refType: "order",
      refId: order.id,
      note: `Đơn ${code}`,
      stockAfter: goodsOf(id).variant.stock - quantity,
      createdAt: now,
    })),
  );
  if (couponUsed && coupon?.id) {
    const weightG = items.reduce(
      (sum, item) => sum + item.weightG * item.quantity,
      0,
    );
    await tx.insert(couponRedemptions).values({
      couponId: coupon.id,
      userId,
      orderId: order.id,
      // A free-shipping coupon is worth the fee it saved.
      discountAmount:
        couponUsed.type === "free_shipping"
          ? baseShippingFee(route, weightG)
          : totals.couponDiscount,
      createdAt: now,
      updatedAt: now,
    });
  }
  if (totals.pointsUsed > 0) {
    await tx.insert(pointLedger).values({
      userId,
      delta: -totals.pointsUsed,
      reason: "order_redeemed",
      orderId: order.id,
      note: `Dùng điểm cho đơn ${code}`,
      balanceAfter: user.pointsBalance - totals.pointsUsed,
      createdAt: now,
    });
  }
  let payment: PaymentStart | null = null;
  if (expiresAt) {
    payment = {
      orderCode: code,
      txnRef: paymentTxnRef(code, 1),
      amount: totals.total,
      provider: vnpayConfig() ? "vnpay" : "mock",
      expiresAt,
    };
    await tx.insert(payments).values({
      orderId: order.id,
      provider: payment.provider,
      txnRef: payment.txnRef,
      amount: payment.amount,
      createdAt: now,
      updatedAt: now,
    });
  }

  await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
  await tx.update(carts).set({ updatedAt: now }).where(eq(carts.id, cart.id));

  // An unpaid VNPay order is confirmed by mail once the money is in.
  const mailIds = online
    ? []
    : [await queueOrderMail(tx, user, order, itemRows, orderConfirmationEmail)];
  return {
    ok: true,
    order: { id: order.id, code, paymentMethod: input.paymentMethod, payment },
    repeated: false,
    effects: { productIds, mailIds },
  };
}
