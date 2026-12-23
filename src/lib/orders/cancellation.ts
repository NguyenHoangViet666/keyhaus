import "server-only";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import {
  couponRedemptions,
  coupons,
  flashSaleItems,
  inventoryMovements,
  orderEvents,
  orders,
  payments,
  pointLedger,
  users,
  variants,
} from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import {
  canTransition,
  CUSTOMER_CANCEL_REASONS,
  type CustomerCancelReason,
  type OrderActor,
} from "@/lib/domain/order-status";
import { sumUnits } from "@/lib/domain/orders";
import { pointsChangesOnCancel } from "@/lib/domain/points";
import { orderCancelledEmail } from "@/lib/mail/order-templates";

import type { OrderEffects } from "./effects";
import {
  lockOwnOrder,
  lockVariants,
  ORDER_TX,
  selectItems,
  type LockedOrder,
} from "./locks";
import { queueOrderMail } from "./mails";

export type Cancellation = {
  actor: OrderActor;
  /** Staff member who cancels; null for the customer and the system. */
  actorId?: number | null;
  /** Shown to the customer and stored on the order. */
  reason: string;
  /** Timeline entry; the reason when left out. */
  note?: string;
};

/**
 * Cancels a locked order and gives everything back (PLAN 6.5): stock, the
 * flash-sale units, the coupon use and the points, in the caller's
 * transaction. The status check on the locked row is what makes a second
 * cancellation impossible, so nothing is ever returned twice.
 */
export async function cancelLockedOrder(
  tx: Tx,
  { order, user }: LockedOrder,
  { actor, actorId = null, reason, note = reason }: Cancellation,
  now: Date,
): Promise<OrderEffects> {
  if (!canTransition(order.status, "cancelled", actor)) {
    throw new Error(`order ${order.code}: ${actor} cannot cancel it now`);
  }
  const items = await selectItems(tx, order.id);

  // Attempts still open can no longer pay this order.
  await tx
    .update(payments)
    .set({ status: "failed", updatedAt: now })
    .where(and(eq(payments.orderId, order.id), eq(payments.status, "pending")));

  const units = sumUnits(
    items.map((item) => ({ id: item.variantId, quantity: item.quantity })),
  );
  const stock = new Map(
    (
      await lockVariants(
        tx,
        units.map((unit) => unit.id),
      )
    ).map((variant) => [variant.id, variant.stock]),
  );
  for (const { id, quantity } of units) {
    await tx
      .update(variants)
      .set({ stock: sql`${variants.stock} + ${quantity}`, updatedAt: now })
      .where(eq(variants.id, id));
  }
  await tx.insert(inventoryMovements).values(
    units.map(({ id, quantity }) => ({
      variantId: id,
      delta: quantity,
      reason: "order_cancel" as const,
      refType: "order",
      refId: order.id,
      note: `Hủy đơn ${order.code}`,
      actorId,
      stockAfter: (stock.get(id) ?? 0) + quantity,
      createdAt: now,
    })),
  );

  const flashUnits = sumUnits(
    items.map((item) => ({
      id: item.flashSaleItemId,
      quantity: item.quantity,
    })),
  );
  for (const { id, quantity } of flashUnits) {
    await tx
      .update(flashSaleItems)
      .set({
        sold: sql`${flashSaleItems.sold} - LEAST(${flashSaleItems.sold}, ${quantity})`,
        updatedAt: now,
      })
      .where(eq(flashSaleItems.id, id));
  }

  const [redemption] = await tx
    .select({
      id: couponRedemptions.id,
      couponId: couponRedemptions.couponId,
    })
    .from(couponRedemptions)
    .where(
      and(
        eq(couponRedemptions.orderId, order.id),
        isNull(couponRedemptions.revertedAt),
      ),
    );
  if (redemption) {
    await tx
      .update(coupons)
      .set({
        usedCount: sql`${coupons.usedCount} - LEAST(${coupons.usedCount}, 1)`,
        updatedAt: now,
      })
      .where(eq(coupons.id, redemption.couponId));
    await tx
      .update(couponRedemptions)
      .set({ revertedAt: now, updatedAt: now })
      .where(eq(couponRedemptions.id, redemption.id));
  }

  const [credited] = await tx
    .select({
      points: sql<string>`COALESCE(SUM(${pointLedger.delta}), 0)`,
    })
    .from(pointLedger)
    .where(
      and(
        eq(pointLedger.orderId, order.id),
        inArray(pointLedger.reason, [
          "order_earned",
          "order_cancel_revoke",
          "return_revoke",
        ]),
      ),
    );
  const changes = pointsChangesOnCancel({
    balance: user.pointsBalance,
    pointsUsed: order.pointsUsed,
    pointsCredited: Math.max(0, Number(credited?.points ?? 0)),
  });
  const last = changes.at(-1);
  if (last) {
    await tx
      .update(users)
      .set({ pointsBalance: last.balanceAfter, updatedAt: now })
      .where(eq(users.id, user.id));
    await tx.insert(pointLedger).values(
      changes.map((change) => ({
        userId: user.id,
        delta: change.delta,
        reason: change.reason,
        orderId: order.id,
        note:
          change.reason === "order_cancel_refund"
            ? `Hoàn điểm đơn hủy ${order.code}`
            : `Thu hồi điểm đơn hủy ${order.code}${
                change.shortfall > 0
                  ? `, thiếu ${change.shortfall} điểm vì đã dùng`
                  : ""
              }`,
        balanceAfter: change.balanceAfter,
        createdAt: now,
      })),
    );
  }

  await tx
    .update(orders)
    .set({
      status: "cancelled",
      cancelledAt: now,
      cancelledReason: reason.slice(0, 255),
      // `paid` stays: the shop still has to send the money back.
      paymentStatus:
        order.status === "pending_payment" ? "failed" : order.paymentStatus,
      updatedAt: now,
    })
    .where(eq(orders.id, order.id));
  await tx.insert(orderEvents).values({
    orderId: order.id,
    fromStatus: order.status,
    toStatus: "cancelled",
    note: note.slice(0, 500),
    actorId,
    createdAt: now,
  });

  const mailId = await queueOrderMail(tx, user, order, items, (data) =>
    orderCancelledEmail(data, {
      reason,
      refundDue: order.paymentStatus === "paid" ? order.total : 0,
    }),
  );
  return {
    productIds: [...new Set(items.map((item) => item.productId))],
    mailIds: [mailId],
  };
}

export type CancelResult =
  | { ok: true; effects: OrderEffects }
  | { ok: false; reason: "not_found" }
  /** Cancelled before, or the shop is already working on it. */
  | { ok: false; reason: "already_cancelled" | "too_late" };

/** The customer cancels an order of theirs (PLAN 6.5). */
export function cancelOwnOrder(
  userId: number,
  code: string,
  reason: CustomerCancelReason,
  now: Date,
): Promise<CancelResult> {
  return withTransaction(async (tx): Promise<CancelResult> => {
    const locked = await lockOwnOrder(tx, userId, code);
    if (!locked) return { ok: false, reason: "not_found" };
    const { status } = locked.order;
    if (status === "cancelled") {
      return { ok: false, reason: "already_cancelled" };
    }
    if (!canTransition(status, "cancelled", "customer")) {
      return { ok: false, reason: "too_late" };
    }
    const text = CUSTOMER_CANCEL_REASONS[reason];
    const effects = await cancelLockedOrder(
      tx,
      locked,
      {
        actor: "customer",
        reason: `${text}.`,
        note: `Khách hủy: ${text}`,
      },
      now,
    );
    return { ok: true, effects };
  }, ORDER_TX);
}
