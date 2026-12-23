import { describe, expect, it } from "vitest";

import {
  ORDER_STATUSES,
  PAYMENT_TXN_STATUSES,
  type OrderStatus,
} from "@/lib/domain/enums";
import {
  decidePayment,
  isRefundDue,
  paymentStatusLabel,
  paymentTxnRef,
} from "@/lib/domain/payments";

const decide = (
  over: Partial<Parameters<typeof decidePayment>[0]> = {},
): string =>
  decidePayment({
    order: "pending_payment",
    attempt: "pending",
    success: true,
    isLatestAttempt: true,
    ...over,
  });

const NOT_WAITING = ORDER_STATUSES.filter(
  (status) => status !== "pending_payment",
);

describe("decidePayment (PLAN 6.5, 6.11)", () => {
  it("money for a waiting order pays it, whichever attempt it came from", () => {
    expect(decide()).toBe("pay_order");
    expect(decide({ isLatestAttempt: false })).toBe("pay_order");
  });

  it("a failed payment cancels the order", () => {
    expect(decide({ success: false })).toBe("cancel_order");
  });

  it("an old attempt that fails does not cancel the one in progress", () => {
    expect(decide({ success: false, isLatestAttempt: false })).toBe(
      "record_failure",
    );
  });

  it("the same result twice changes nothing", () => {
    for (const order of ORDER_STATUSES) {
      for (const success of [true, false]) {
        expect(decide({ order, attempt: "success", success })).toBe(
          "already_handled",
        );
      }
      expect(decide({ order, attempt: "failed", success: false })).toBe(
        "already_handled",
      );
    }
  });

  it("late money is never lost and never brings an order back", () => {
    for (const order of NOT_WAITING) {
      for (const attempt of ["pending", "failed"] as const) {
        expect(decide({ order, attempt })).toBe("refund_due");
      }
    }
  });

  it("a late failure leaves the order alone", () => {
    for (const order of NOT_WAITING) {
      expect(decide({ order, success: false })).toBe("record_failure");
    }
  });

  it("only a waiting order is ever moved", () => {
    const moved = new Set<OrderStatus>();
    for (const order of ORDER_STATUSES)
      for (const attempt of PAYMENT_TXN_STATUSES)
        for (const success of [true, false])
          for (const isLatestAttempt of [true, false]) {
            const decision = decide({
              order,
              attempt,
              success,
              isLatestAttempt,
            });
            if (decision === "pay_order" || decision === "cancel_order")
              moved.add(order);
          }
    expect([...moved]).toEqual(["pending_payment"]);
  });
});

describe("refunds and labels", () => {
  it("a paid order that was cancelled waits for its refund", () => {
    const order = { status: "cancelled", paymentStatus: "paid" } as const;
    expect(isRefundDue(order)).toBe(true);
    expect(paymentStatusLabel(order)).toBe("Đã thanh toán, chờ hoàn tiền");
    expect(isRefundDue({ ...order, paymentStatus: "refunded" })).toBe(false);
    expect(isRefundDue({ ...order, status: "pending" })).toBe(false);
  });

  it("labels every payment status", () => {
    const label = (paymentStatus: "unpaid" | "paid" | "refunded" | "failed") =>
      paymentStatusLabel({ status: "pending", paymentStatus });
    expect(label("unpaid")).toBe("Chưa thanh toán");
    expect(label("paid")).toBe("Đã thanh toán");
    expect(label("refunded")).toBe("Đã hoàn tiền");
    expect(label("failed")).toBe("Thanh toán không thành công");
  });

  it("numbers the attempts of an order", () => {
    expect(paymentTxnRef("KH261219-7XQ4M", 2)).toBe("KH261219-7XQ4M-2");
  });
});
