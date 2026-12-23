import type { OrderStatus, PaymentStatus, PaymentTxnStatus } from "./enums";

/**
 * What a payment result does to an order (PLAN 6.5, 6.11). Pure: the IPN and
 * the mock payment page lock the rows, ask this function, then write.
 */

export type PaymentDecision =
  /** This result was processed before: change nothing. */
  | "already_handled"
  /** The money is here: `pending_payment` -> `pending`. */
  | "pay_order"
  /** The money is here but the order cannot take it: keep a trace, refund. */
  | "refund_due"
  /** The payment failed: `pending_payment` -> `cancelled`. */
  | "cancel_order"
  /** Failed, and nothing depends on this attempt any more. */
  | "record_failure";

export function decidePayment(input: {
  order: OrderStatus;
  /** Status of this attempt before the result came in. */
  attempt: PaymentTxnStatus;
  success: boolean;
  /** The customer did not start another payment after this one. */
  isLatestAttempt: boolean;
}): PaymentDecision {
  const { order, attempt, success, isLatestAttempt } = input;
  if (attempt === "success") return "already_handled";
  if (!success) {
    if (attempt === "failed") return "already_handled";
    return order === "pending_payment" && isLatestAttempt
      ? "cancel_order"
      : "record_failure";
  }
  // Also after a failure was reported for this attempt: money is money.
  return order === "pending_payment" ? "pay_order" : "refund_due";
}

/** The shop holds money for an order it will not deliver. */
export const isRefundDue = (order: {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
}): boolean => order.status === "cancelled" && order.paymentStatus === "paid";

export function paymentStatusLabel(order: {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
}): string {
  if (isRefundDue(order)) return "Đã thanh toán, chờ hoàn tiền";
  switch (order.paymentStatus) {
    case "unpaid":
      return "Chưa thanh toán";
    case "paid":
      return "Đã thanh toán";
    case "refunded":
      return "Đã hoàn tiền";
    case "failed":
      return "Thanh toán không thành công";
  }
}

/** `KH261219-7XQ4M-2`: every try at paying is its own transaction. */
export const paymentTxnRef = (orderCode: string, attempt: number): string =>
  `${orderCode}-${attempt}`;

/**
 * Received payments the shop still has to send back (PLAN 6.11): all of them
 * once the order is cancelled, otherwise everything after the first one. That
 * first one is what the order was paid with.
 */
export function refundsDue<
  P extends {
    status: PaymentTxnStatus;
    /** When the money came in, epoch milliseconds. */
    settledAt: number;
    refundedAt: number | null;
  },
>(order: { status: OrderStatus }, payments: ReadonlyArray<P>): P[] {
  const received = payments
    .filter((payment) => payment.status === "success")
    .sort((a, b) => a.settledAt - b.settledAt);
  const owed = order.status === "cancelled" ? received : received.slice(1);
  return owed.filter((payment) => payment.refundedAt === null);
}
