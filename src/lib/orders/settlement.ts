import "server-only";

import { and, asc, desc, eq, lte, or } from "drizzle-orm";

import { orderEvents, orders, payments } from "@/lib/db/schema";
import { db } from "@/lib/db/client";
import { withTransaction, type Tx } from "@/lib/db/tx";
import type { PaymentProvider } from "@/lib/domain/enums";
import { formatVnd } from "@/lib/domain/money";
import {
  canPayNow,
  canTransition,
  COMPLETE_AFTER_DAYS,
  COMPLETE_AFTER_MS,
  isPaymentOverdue,
  isReadyToComplete,
  PAYMENT_WINDOW_MINUTES,
} from "@/lib/domain/order-status";
import { decidePayment, paymentTxnRef } from "@/lib/domain/payments";
import {
  orderConfirmationEmail,
  refundDueEmail,
} from "@/lib/mail/order-templates";
import type { PaymentStart } from "@/lib/payments/start";
import { vnpayConfig } from "@/lib/payments/vnpay";

import { cancelLockedOrder } from "./cancellation";
import { mergeEffects, NO_EFFECTS, type OrderEffects } from "./effects";
import {
  lockOrder,
  lockOwnOrder,
  ORDER_TX,
  selectItems,
  type LockedOrder,
  type OrderRow,
} from "./locks";
import { queueOrderMail } from "./mails";

/** Payment results and deadlines (PLAN 6.5, 6.11). */

const clockOf = (order: OrderRow) => ({
  status: order.status,
  paymentExpiresAt: order.paymentExpiresAt?.getTime() ?? null,
  deliveredAt: order.deliveredAt?.getTime() ?? null,
});

// ---- payment results ------------------------------------------------------

export type PaymentReport = {
  txnRef: string;
  provider: PaymentProvider;
  /** Whole VND; null when the provider sent something unreadable. */
  amount: number | null;
  success: boolean;
  /** Trimmed payload for `payments.raw`: no card or account details. */
  summary: Record<string, string>;
};

export type SettleResult = {
  outcome: "done" | "already_handled" | "unknown_payment" | "wrong_amount";
  effects: OrderEffects;
};

/**
 * Applies the result of one payment attempt, exactly once. The caller has
 * already checked where the report comes from (signature, or the mock page).
 */
export function settlePayment(
  report: PaymentReport,
  now: Date,
): Promise<SettleResult> {
  const answer = (
    outcome: SettleResult["outcome"],
    effects = NO_EFFECTS,
  ): SettleResult => ({ outcome, effects });

  return withTransaction(async (tx) => {
    const [found] = await tx
      .select({ orderId: payments.orderId })
      .from(payments)
      .where(
        and(
          eq(payments.txnRef, report.txnRef),
          eq(payments.provider, report.provider),
        ),
      );
    if (!found) return answer("unknown_payment");
    const locked = await lockOrder(tx, found.orderId);
    if (!locked) return answer("unknown_payment");
    const attempts = await lockAttempts(tx, found.orderId);
    const attempt = attempts.find((row) => row.txnRef === report.txnRef);
    if (!attempt) return answer("unknown_payment");
    if (report.amount !== attempt.amount) return answer("wrong_amount");

    const { order } = locked;
    const decision = decidePayment({
      order: order.status,
      attempt: attempt.status,
      success: report.success,
      isLatestAttempt: attempts.at(-1)?.id === attempt.id,
    });
    if (decision === "already_handled") return answer("already_handled");

    await tx
      .update(payments)
      .set({
        status: report.success ? "success" : "failed",
        raw: report.summary,
        updatedAt: now,
      })
      .where(eq(payments.id, attempt.id));

    switch (decision) {
      case "pay_order":
        return answer("done", await markPaid(tx, locked, now));
      case "refund_due":
        return answer(
          "done",
          await keepForRefund(tx, locked, attempt.amount, now),
        );
      case "cancel_order":
        return answer(
          "done",
          await cancelLockedOrder(
            tx,
            locked,
            { actor: "system", reason: "Thanh toán VNPay không thành công." },
            now,
          ),
        );
      case "record_failure":
        return answer("done");
    }
  }, ORDER_TX);
}

/** Oldest first. */
const lockAttempts = (tx: Tx, orderId: number) =>
  tx
    .select({
      id: payments.id,
      txnRef: payments.txnRef,
      amount: payments.amount,
      provider: payments.provider,
      status: payments.status,
    })
    .from(payments)
    .where(eq(payments.orderId, orderId))
    .orderBy(asc(payments.id))
    .for("update");

/** `pending_payment` -> `pending`. */
async function markPaid(
  tx: Tx,
  { order, user }: LockedOrder,
  now: Date,
): Promise<OrderEffects> {
  if (!canTransition(order.status, "pending", "system")) {
    throw new Error(`order ${order.code} does not wait for a payment`);
  }
  await tx
    .update(orders)
    .set({
      status: "pending",
      paymentStatus: "paid",
      paidAt: now,
      updatedAt: now,
    })
    .where(eq(orders.id, order.id));
  await tx.insert(orderEvents).values({
    orderId: order.id,
    fromStatus: order.status,
    toStatus: "pending",
    note: "Thanh toán VNPay thành công",
    actorId: null,
    createdAt: now,
  });
  const items = await selectItems(tx, order.id);
  const mailId = await queueOrderMail(
    tx,
    user,
    order,
    items,
    orderConfirmationEmail,
  );
  return { productIds: [], mailIds: [mailId] };
}

/**
 * Money for an order that was cancelled in the meantime, or a second payment
 * of one order. The stock is gone, so the order is not brought back: the
 * payment is recorded and the order shows that a refund is due.
 */
async function keepForRefund(
  tx: Tx,
  { order, user }: LockedOrder,
  amount: number,
  now: Date,
): Promise<OrderEffects> {
  const cancelled = order.status === "cancelled";
  await tx
    .update(orders)
    .set({
      paymentStatus: "paid",
      paidAt: order.paidAt ?? now,
      updatedAt: now,
    })
    .where(eq(orders.id, order.id));
  await tx.insert(orderEvents).values({
    orderId: order.id,
    fromStatus: order.status,
    toStatus: order.status,
    note: cancelled
      ? `VNPay báo đã nhận ${formatVnd(amount)} sau khi đơn bị hủy. Shop cần hoàn lại khoản này.`
      : `VNPay báo nhận thêm ${formatVnd(amount)} cho đơn đã thanh toán. Shop cần hoàn lại khoản này.`,
    actorId: null,
    createdAt: now,
  });
  const items = await selectItems(tx, order.id);
  const mailId = await queueOrderMail(tx, user, order, items, (data) =>
    refundDueEmail(data, amount),
  );
  return { productIds: [], mailIds: [mailId] };
}

// ---- paying again -----------------------------------------------------------

export type StartPaymentResult =
  | { ok: true; payment: PaymentStart; effects: OrderEffects }
  | {
      ok: false;
      reason: "not_found" | "expired" | "not_waiting";
      effects: OrderEffects;
    };

/**
 * "Thanh toán lại" while the order still has time (PLAN 6.11). VNPay accepts
 * a transaction reference once, so every try gets its own; the mock page has
 * no such rule and goes on with the attempt that is open.
 */
export function startPayment(
  userId: number,
  code: string,
  now: Date,
): Promise<StartPaymentResult> {
  const provider: PaymentProvider = vnpayConfig() ? "vnpay" : "mock";
  return withTransaction(async (tx): Promise<StartPaymentResult> => {
    const locked = await lockOwnOrder(tx, userId, code);
    if (!locked) {
      return { ok: false, reason: "not_found", effects: NO_EFFECTS };
    }
    const { order } = locked;
    if (isPaymentOverdue(clockOf(order), now.getTime())) {
      const effects = await cancelOverdue(tx, locked, now);
      return { ok: false, reason: "expired", effects };
    }
    const expiresAt = order.paymentExpiresAt;
    if (!canPayNow(clockOf(order), now.getTime()) || !expiresAt) {
      return { ok: false, reason: "not_waiting", effects: NO_EFFECTS };
    }
    const attempts = await lockAttempts(tx, order.id);
    const last = attempts.at(-1);
    let txnRef = paymentTxnRef(order.code, attempts.length + 1);
    if (
      provider === "mock" &&
      last?.provider === "mock" &&
      last.status === "pending"
    ) {
      txnRef = last.txnRef;
    } else {
      await tx.insert(payments).values({
        orderId: order.id,
        provider,
        txnRef,
        amount: order.total,
        createdAt: now,
        updatedAt: now,
      });
    }
    return {
      ok: true,
      payment: {
        orderCode: order.code,
        txnRef,
        amount: order.total,
        provider,
        expiresAt,
      },
      effects: NO_EFFECTS,
    };
  }, ORDER_TX);
}

// ---- mock payment page ------------------------------------------------------

export type MockPayment = {
  orderCode: string;
  txnRef: string;
  amount: number;
  /** Epoch milliseconds. */
  expiresAt: number;
};

/**
 * The payment behind `/checkout/mock-vnpay?ref=`: only the customer's own,
 * only while the order waits and has time left, and only when VNPay is not
 * configured. null otherwise (a 404 page).
 */
export async function findMockPayment(
  userId: number,
  txnRef: string,
  now: Date,
): Promise<MockPayment | null> {
  if (vnpayConfig()) return null;
  const [row] = await db
    .select({
      orderCode: orders.code,
      status: orders.status,
      paymentExpiresAt: orders.paymentExpiresAt,
      amount: payments.amount,
    })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .where(
      and(
        eq(payments.txnRef, txnRef),
        eq(payments.provider, "mock"),
        eq(payments.status, "pending"),
        eq(orders.userId, userId),
      ),
    );
  if (!row?.paymentExpiresAt) return null;
  const expiresAt = row.paymentExpiresAt.getTime();
  return canPayNow(
    { status: row.status, paymentExpiresAt: expiresAt },
    now.getTime(),
  )
    ? { orderCode: row.orderCode, txnRef, amount: row.amount, expiresAt }
    : null;
}

// ---- deadlines ----------------------------------------------------------------

const cancelOverdue = (tx: Tx, locked: LockedOrder, now: Date) =>
  cancelLockedOrder(
    tx,
    locked,
    {
      actor: "system",
      reason: `Quá hạn thanh toán VNPay (${PAYMENT_WINDOW_MINUTES} phút).`,
    },
    now,
  );

async function complete(tx: Tx, { order }: LockedOrder, now: Date) {
  await tx
    .update(orders)
    .set({ status: "completed", updatedAt: now })
    .where(eq(orders.id, order.id));
  await tx.insert(orderEvents).values({
    orderId: order.id,
    fromStatus: order.status,
    toStatus: "completed",
    note: `Tự động hoàn tất sau ${COMPLETE_AFTER_DAYS} ngày`,
    actorId: null,
    createdAt: now,
  });
}

export type DueResult = {
  cancelled: number;
  completed: number;
  /** Orders that could not be handled; the next run tries again. */
  failed: number;
  effects: OrderEffects;
};

/** Which of the orders that are due; everything without it. */
export type DueScope = {
  userId?: number;
  code?: string;
  /** At most this many, newest first. For pages, which cannot take for ever. */
  newest?: number;
};

/**
 * Cancels unpaid orders past their 15 minutes and closes orders delivered 7
 * days ago. Whoever is about to read orders calls it first: customer pages
 * for their customer, admin pages for what they show, and `npm run jobs` for
 * everybody (PLAN 6.5, 6.11).
 * Each order has its own transaction and is checked again once it is locked,
 * so a payment that arrives at the same moment wins or loses as a whole.
 */
export async function settleDueOrders(
  now: Date,
  { userId, code, newest }: DueScope = {},
): Promise<DueResult> {
  const waiting = db
    .select({ id: orders.id, code: orders.code })
    .from(orders)
    .where(
      and(
        userId === undefined ? undefined : eq(orders.userId, userId),
        code === undefined ? undefined : eq(orders.code, code),
        or(
          and(
            eq(orders.status, "pending_payment"),
            lte(orders.paymentExpiresAt, now),
          ),
          and(
            eq(orders.status, "delivered"),
            lte(
              orders.deliveredAt,
              new Date(now.getTime() - COMPLETE_AFTER_MS),
            ),
          ),
        ),
      ),
    )
    .$dynamic();
  const due = await (newest === undefined
    ? waiting.orderBy(asc(orders.id))
    : waiting.orderBy(desc(orders.id)).limit(newest));

  const result: DueResult = {
    cancelled: 0,
    completed: 0,
    failed: 0,
    effects: NO_EFFECTS,
  };
  for (const { id, code } of due) {
    try {
      const effects = await withTransaction(async (tx) => {
        const locked = await lockOrder(tx, id);
        if (!locked) return null;
        const clock = clockOf(locked.order);
        if (isPaymentOverdue(clock, now.getTime())) {
          return cancelOverdue(tx, locked, now);
        }
        if (isReadyToComplete(clock, now.getTime())) {
          await complete(tx, locked, now);
          return "completed" as const;
        }
        return null;
      }, ORDER_TX);
      if (effects === "completed") result.completed += 1;
      else if (effects) {
        result.cancelled += 1;
        result.effects = mergeEffects(result.effects, effects);
      }
    } catch (error) {
      result.failed += 1;
      const reason = error instanceof Error ? error.name : "unknown error";
      console.error(`[orders] ${code} could not be settled: ${reason}`);
    }
  }
  return result;
}
