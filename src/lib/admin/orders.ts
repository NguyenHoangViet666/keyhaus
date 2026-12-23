import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

import { audit, type AdminActor } from "@/lib/audit";
import {
  orderEvents,
  orders,
  payments,
  pointLedger,
  products,
  users,
} from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import { diffFields } from "@/lib/domain/audit";
import type { OrderStatus } from "@/lib/domain/enums";
import { formatVnd } from "@/lib/domain/money";
import {
  canTransition,
  COMPLETE_AFTER_DAYS,
  ORDER_STATUS_LABELS,
  transitionRequires,
} from "@/lib/domain/order-status";
import { sumUnits } from "@/lib/domain/orders";
import { refundsDue } from "@/lib/domain/payments";
import {
  moneyReturnedEmail,
  orderConfirmedEmail,
  orderDeliveredEmail,
  orderShippedEmail,
} from "@/lib/mail/order-templates";
import { cancelLockedOrder } from "@/lib/orders/cancellation";
import type { OrderEffects } from "@/lib/orders/effects";
import {
  lockOrder,
  ORDER_TX,
  selectItems,
  type LockedOrder,
} from "@/lib/orders/locks";
import { queueOrderMail } from "@/lib/orders/mails";

import { fieldRefusal, Refusal } from "./refusal";

/** What staff do with an order (PLAN 6.5). Every change is one transaction. */

export type OrderMove = {
  code: string;
  to: OrderStatus;
  trackingCode: string | null;
  carrier: string | null;
  /** Shown to the customer. */
  reason: string | null;
};

async function lockByCode(tx: Tx, code: string): Promise<LockedOrder> {
  const [found] = await tx
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.code, code));
  const locked = found ? await lockOrder(tx, found.id) : null;
  if (!locked) throw new Refusal("Không có đơn này.");
  return locked;
}

/** Fields the audit log compares. */
const traced = (order: LockedOrder["order"]) => ({
  status: order.status,
  paymentStatus: order.paymentStatus,
  trackingCode: order.trackingCode,
  carrier: order.carrier,
  cancelledReason: order.cancelledReason,
});

/** One step along `ALLOWED_TRANSITIONS`, checked on the locked row. */
export function moveOrder(
  actor: AdminActor,
  move: OrderMove,
  now: Date,
): Promise<OrderEffects> {
  return withTransaction(async (tx) => {
    const locked = await lockByCode(tx, move.code);
    const { order } = locked;
    if (!canTransition(order.status, move.to, actor.role)) {
      throw new Refusal(
        `Đơn đang ở trạng thái "${ORDER_STATUS_LABELS[order.status]}" nên không chuyển sang "${ORDER_STATUS_LABELS[move.to]}" được.`,
      );
    }
    const needs = transitionRequires(order.status, move.to);
    if (needs === "tracking_code" && !move.trackingCode) {
      throw fieldRefusal("trackingCode", "Nhập mã vận đơn");
    }
    if (needs === "reason" && !move.reason) {
      throw fieldRefusal("reason", "Nhập lý do hủy, khách sẽ đọc được");
    }

    const effects = await applyMove(tx, locked, actor, move, now);

    const [after] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, order.id));
    if (!after) throw new Error(`order ${order.code} is gone`);
    await audit(
      tx,
      actor,
      {
        action: "order.status_change",
        entityType: "order",
        entityId: order.id,
        changes: diffFields(traced(order), traced(after)),
      },
      now,
    );
    return effects;
  }, ORDER_TX);
}

async function applyMove(
  tx: Tx,
  locked: LockedOrder,
  actor: AdminActor,
  move: OrderMove,
  now: Date,
): Promise<OrderEffects> {
  const { order, user } = locked;
  const step = async (
    changes: Partial<typeof orders.$inferInsert>,
    note: string | null,
  ) => {
    await tx
      .update(orders)
      .set({ ...changes, status: move.to, updatedAt: now })
      .where(eq(orders.id, order.id));
    await tx.insert(orderEvents).values({
      orderId: order.id,
      fromStatus: order.status,
      toStatus: move.to,
      note,
      actorId: actor.id,
      createdAt: now,
    });
  };

  switch (move.to) {
    case "confirmed": {
      await step({ confirmedAt: now }, null);
      const items = await selectItems(tx, order.id);
      return {
        productIds: [],
        mailIds: [
          await queueOrderMail(tx, user, order, items, orderConfirmedEmail),
        ],
      };
    }

    case "shipping": {
      const { carrier } = move;
      const trackingCode = move.trackingCode ?? "";
      await step({ shippedAt: now, trackingCode, carrier }, null);
      const items = await selectItems(tx, order.id);
      return {
        productIds: [],
        mailIds: [
          await queueOrderMail(tx, user, order, items, (data) =>
            orderShippedEmail(data, { trackingCode, carrier }),
          ),
        ],
      };
    }

    case "delivered":
      await step(
        order.paymentMethod === "cod"
          ? { deliveredAt: now, paymentStatus: "paid", paidAt: now }
          : { deliveredAt: now },
        null,
      );
      return completeDelivery(tx, locked, now);

    case "completed":
      await step({}, "Shop chốt đơn");
      return { productIds: [], mailIds: [] };

    case "cancelled":
      return cancelLockedOrder(
        tx,
        locked,
        {
          actor: actor.role,
          actorId: actor.id,
          reason:
            move.reason ??
            (order.status === "shipping"
              ? "Giao hàng không thành công, hàng đã về lại shop."
              : "Shop không thể nhận đơn này."),
        },
        now,
      );

    case "pending_payment":
    case "pending":
      throw new Error(`nobody moves an order to ${move.to} by hand`);
  }
}

/** Points, units sold and the mail of a delivered order. */
async function completeDelivery(
  tx: Tx,
  { order, user }: LockedOrder,
  now: Date,
): Promise<OrderEffects> {
  const items = await selectItems(tx, order.id);
  const sold = sumUnits(
    items.map((item) => ({ id: item.productId, quantity: item.quantity })),
  );
  for (const { id, quantity } of sold) {
    await tx
      .update(products)
      .set({ soldCount: sql`${products.soldCount} + ${quantity}` })
      .where(eq(products.id, id));
  }
  if (order.pointsEarned > 0) {
    const balanceAfter = user.pointsBalance + order.pointsEarned;
    await tx
      .update(users)
      .set({ pointsBalance: balanceAfter, updatedAt: now })
      .where(eq(users.id, user.id));
    await tx.insert(pointLedger).values({
      userId: user.id,
      delta: order.pointsEarned,
      reason: "order_earned",
      orderId: order.id,
      note: `Tích điểm đơn ${order.code}`,
      balanceAfter,
      createdAt: now,
    });
  }
  const mailId = await queueOrderMail(tx, user, order, items, (data) =>
    orderDeliveredEmail(data, {
      pointsEarned: order.pointsEarned,
      returnDays: COMPLETE_AFTER_DAYS,
    }),
  );
  return { productIds: sold.map(({ id }) => id), mailIds: [mailId] };
}

/** Corrects a tracking code while the parcel is on its way. */
export function changeTracking(
  actor: AdminActor,
  input: { code: string; trackingCode: string; carrier: string | null },
  now: Date,
): Promise<void> {
  return withTransaction(async (tx) => {
    const { order } = await lockByCode(tx, input.code);
    if (order.status !== "shipping") {
      throw new Refusal("Chỉ sửa được mã vận đơn khi đơn đang giao.");
    }
    const { trackingCode, carrier } = input;
    if (order.trackingCode === trackingCode && order.carrier === carrier) {
      return;
    }
    await tx
      .update(orders)
      .set({ trackingCode, carrier, updatedAt: now })
      .where(eq(orders.id, order.id));
    await tx.insert(orderEvents).values({
      orderId: order.id,
      fromStatus: order.status,
      toStatus: order.status,
      note: `Mã vận đơn đổi thành ${trackingCode}${carrier ? ` (${carrier})` : ""}`,
      actorId: actor.id,
      createdAt: now,
    });
    await audit(
      tx,
      actor,
      {
        action: "order.tracking_change",
        entityType: "order",
        entityId: order.id,
        changes: diffFields(traced(order), {
          ...traced(order),
          trackingCode,
          carrier,
        }),
      },
      now,
    );
  }, ORDER_TX);
}

/**
 * Notes that the shop has sent a received payment back (PLAN 6.11): money for
 * a cancelled order, or a second payment of the same one. The transfer itself
 * happens in the VNPay merchant portal.
 */
export function markPaymentRefunded(
  actor: AdminActor,
  input: { code: string; paymentId: number },
  now: Date,
): Promise<OrderEffects> {
  return withTransaction(async (tx) => {
    const { order, user } = await lockByCode(tx, input.code);
    const attempts = await tx
      .select()
      .from(payments)
      .where(eq(payments.orderId, order.id))
      .orderBy(asc(payments.id))
      .for("update");
    const due = refundsDue(
      order,
      attempts.map((payment) => ({
        id: payment.id,
        amount: payment.amount,
        txnRef: payment.txnRef,
        status: payment.status,
        settledAt: payment.updatedAt.getTime(),
        refundedAt: payment.refundedAt?.getTime() ?? null,
      })),
    );
    const payment = due.find(({ id }) => id === input.paymentId);
    if (!payment) {
      throw new Refusal(
        "Khoản này không cần hoàn, hoặc đã được đánh dấu hoàn rồi.",
      );
    }
    await tx
      .update(payments)
      .set({
        refundedAt: now,
        refundedBy: actor.id,
        // Stays the moment the money came in, which `refundsDue` sorts by.
        updatedAt: sql`${payments.updatedAt}`,
      })
      .where(and(eq(payments.id, payment.id)));

    const settled = order.status === "cancelled" && due.length === 1;
    const paymentStatus = settled ? "refunded" : order.paymentStatus;
    await tx
      .update(orders)
      .set({ paymentStatus, updatedAt: now })
      .where(eq(orders.id, order.id));
    await tx.insert(orderEvents).values({
      orderId: order.id,
      fromStatus: order.status,
      toStatus: order.status,
      note: `Shop đã hoàn lại ${formatVnd(payment.amount)} thanh toán qua VNPay`,
      actorId: actor.id,
      createdAt: now,
    });
    const items = await selectItems(tx, order.id);
    const mailId = await queueOrderMail(tx, user, order, items, (data) =>
      moneyReturnedEmail(data, payment.amount),
    );
    await audit(
      tx,
      actor,
      {
        action: "order.refund",
        entityType: "order",
        entityId: order.id,
        changes: {
          ...diffFields(
            { paymentStatus: order.paymentStatus },
            { paymentStatus },
          ),
          [`${payment.txnRef}.refunded_at`]: [null, now.toISOString()],
          [`${payment.txnRef}.amount`]: [payment.amount, payment.amount],
        },
      },
      now,
    );
    return { productIds: [], mailIds: [mailId] };
  }, ORDER_TX);
}
