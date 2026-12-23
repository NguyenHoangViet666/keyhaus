import { describe, expect, it } from "vitest";

import { ORDER_STATUSES, type OrderStatus } from "@/lib/domain/enums";
import {
  canPayNow,
  canTransition,
  initialStatus,
  isPaymentOverdue,
  isReadyToComplete,
  transitionRequires,
  type OrderActor,
} from "@/lib/domain/order-status";

const ACTORS: OrderActor[] = ["system", "customer", "staff", "admin"];

/** The diagram of PLAN 6.5, written out by hand: from, to, who. */
const DIAGRAM: Array<[OrderStatus, OrderStatus, OrderActor[]]> = [
  ["pending_payment", "pending", ["system"]],
  ["pending_payment", "cancelled", ["system", "customer"]],
  ["pending", "confirmed", ["staff", "admin"]],
  ["pending", "cancelled", ["customer", "staff", "admin"]],
  ["confirmed", "shipping", ["staff", "admin"]],
  ["confirmed", "cancelled", ["staff", "admin"]],
  ["shipping", "delivered", ["staff", "admin"]],
  ["shipping", "cancelled", ["staff", "admin"]],
  ["delivered", "completed", ["system", "staff", "admin"]],
];

describe("canTransition (PLAN 6.5)", () => {
  // 7 x 7 statuses x 4 actors: nothing outside the diagram may pass.
  for (const from of ORDER_STATUSES) {
    for (const to of ORDER_STATUSES) {
      const allowed =
        DIAGRAM.find(([a, b]) => a === from && b === to)?.[2] ?? [];
      it(`${from} -> ${to}: ${allowed.join(", ") || "nobody"}`, () => {
        expect(
          ACTORS.filter((actor) => canTransition(from, to, actor)),
        ).toEqual(allowed);
      });
    }
  }

  it("a cancelled order never comes back, not even for the system", () => {
    expect(
      ORDER_STATUSES.filter((to) => canTransition("cancelled", to, "system")),
    ).toEqual([]);
  });
});

describe("transitionRequires", () => {
  it("shipping needs a tracking code, a late cancellation a reason", () => {
    expect(transitionRequires("confirmed", "shipping")).toBe("tracking_code");
    expect(transitionRequires("confirmed", "cancelled")).toBe("reason");
    expect(transitionRequires("shipping", "cancelled")).toBe("reason");
    expect(transitionRequires("pending", "cancelled")).toBeNull();
    expect(transitionRequires("shipping", "delivered")).toBeNull();
  });
});

describe("initialStatus", () => {
  it("COD waits for the shop, VNPay for the money", () => {
    expect(initialStatus("cod")).toBe("pending");
    expect(initialStatus("vnpay")).toBe("pending_payment");
  });
});

describe("payment window (PLAN 6.11)", () => {
  const deadline = Date.UTC(2026, 11, 22, 3, 15);
  const waiting = {
    status: "pending_payment" as const,
    paymentExpiresAt: deadline,
  };

  it("ends exactly at payment_expires_at", () => {
    expect(isPaymentOverdue(waiting, deadline - 1)).toBe(false);
    expect(canPayNow(waiting, deadline - 1)).toBe(true);
    expect(isPaymentOverdue(waiting, deadline)).toBe(true);
    expect(canPayNow(waiting, deadline)).toBe(false);
  });

  it("only concerns orders that still wait for a payment", () => {
    const paid = { ...waiting, status: "pending" as const };
    expect(isPaymentOverdue(paid, deadline + 1)).toBe(false);
    expect(canPayNow(paid, deadline - 1)).toBe(false);
    expect(
      isPaymentOverdue({ ...waiting, paymentExpiresAt: null }, deadline),
    ).toBe(false);
  });
});

describe("isReadyToComplete", () => {
  const deliveredAt = Date.UTC(2026, 11, 10, 5);
  const week = 7 * 24 * 60 * 60 * 1000;

  it("7 days after delivery, not a moment before", () => {
    const order = { status: "delivered" as const, deliveredAt };
    expect(isReadyToComplete(order, deliveredAt + week - 1)).toBe(false);
    expect(isReadyToComplete(order, deliveredAt + week)).toBe(true);
  });

  it("only delivered orders", () => {
    const later = deliveredAt + 2 * week;
    expect(isReadyToComplete({ status: "shipping", deliveredAt }, later)).toBe(
      false,
    );
    expect(isReadyToComplete({ status: "completed", deliveredAt }, later)).toBe(
      false,
    );
    expect(
      isReadyToComplete({ status: "delivered", deliveredAt: null }, later),
    ).toBe(false);
  });
});
