import { describe, expect, it } from "vitest";

import {
  ORDER_STATUSES,
  RETURN_REASONS,
  RETURN_STATUSES,
  type OrderStatus,
} from "@/lib/domain/enums";
import {
  ORDER_CODE_PATTERN,
  RETURN_CODE_PATTERN,
  returnCode,
} from "@/lib/domain/order-code";
import { isReadyToComplete } from "@/lib/domain/order-status";
import {
  checkReturn,
  holdsUnits,
  RETURN_REASON_LABELS,
  RETURN_REFUSAL_MESSAGES,
  RETURN_STATUS_LABELS,
  returnableLines,
  returnDeadline,
  returnRefusal,
  tooManyMessage,
} from "@/lib/domain/returns";

// PLAN 6.9, 12.1: 7 days, and never more units than were bought.

const DAY = 24 * 60 * 60 * 1000;
const DELIVERED = Date.UTC(2026, 11, 10, 3, 4, 5, 6);

const refusal = (status: OrderStatus, now: number, deliveredAt = DELIVERED) =>
  returnRefusal({ status, deliveredAt }, now);

describe("returnRefusal: 7 days from delivery", () => {
  it("is open from delivery until the last millisecond of the 7th day", () => {
    expect(returnDeadline(DELIVERED)).toBe(DELIVERED + 7 * DAY);
    expect(refusal("delivered", DELIVERED)).toBeNull();
    expect(refusal("delivered", DELIVERED + 7 * DAY - 1)).toBeNull();
  });

  it("is over at exactly 7 days, the moment the order completes", () => {
    const end = DELIVERED + 7 * DAY;
    expect(refusal("delivered", end)).toBe("expired");
    expect(refusal("completed", end)).toBe("expired");
    for (const now of [end - 1, end]) {
      const order = { status: "delivered", deliveredAt: DELIVERED } as const;
      expect(returnRefusal(order, now) === null).toBe(
        !isReadyToComplete(order, now),
      );
    }
  });

  it("only takes delivered orders", () => {
    const now = DELIVERED + DAY;
    const answers = Object.fromEntries(
      ORDER_STATUSES.map((status) => [status, refusal(status, now)]),
    );
    expect(answers).toEqual({
      pending_payment: "not_delivered",
      pending: "not_delivered",
      confirmed: "not_delivered",
      shipping: "not_delivered",
      cancelled: "not_delivered",
      delivered: null,
      // Closed by the shop before the 7 days were over.
      completed: "closed",
    });
    expect(returnRefusal({ status: "delivered", deliveredAt: null }, now)).toBe(
      "not_delivered",
    );
  });

  it("says why", () => {
    expect(RETURN_REFUSAL_MESSAGES.expired).toContain("7 ngày");
  });
});

describe("returnableLines", () => {
  // A flash sale split one variant into two lines (PLAN 6.1).
  const bought = [
    { id: 1, quantity: 2 },
    { id: 2, quantity: 3 },
  ];

  it("is everything when nothing was asked for", () => {
    expect(returnableLines(bought, [])).toEqual([
      { orderItemId: 1, remaining: 2 },
      { orderItemId: 2, remaining: 3 },
    ]);
  });

  it("takes off every earlier request, line by line", () => {
    const requested = RETURN_STATUSES.map((status) => ({
      orderItemId: 2,
      quantity: 1,
      status,
    }));
    // Four of the five requests hold a unit; 3 were bought.
    expect(returnableLines(bought, requested)).toEqual([
      { orderItemId: 1, remaining: 2 },
      { orderItemId: 2, remaining: 0 },
    ]);
  });

  it("gives the units of a rejected request back", () => {
    expect(RETURN_STATUSES.filter((status) => !holdsUnits(status))).toEqual([
      "rejected",
    ]);
    expect(
      returnableLines(bought, [
        { orderItemId: 1, quantity: 2, status: "rejected" },
        { orderItemId: 1, quantity: 1, status: "requested" },
      ])[0],
    ).toEqual({ orderItemId: 1, remaining: 1 });
  });
});

describe("checkReturn", () => {
  const available = [
    { orderItemId: 1, remaining: 2 },
    { orderItemId: 2, remaining: 3 },
    { orderItemId: 3, remaining: 0 },
  ];

  it("accepts up to what is left and drops untouched lines", () => {
    expect(
      checkReturn(available, [
        { orderItemId: 1, quantity: 2 },
        { orderItemId: 2, quantity: 1 },
        { orderItemId: 3, quantity: 0 },
      ]),
    ).toEqual({
      ok: true,
      lines: [
        { orderItemId: 1, quantity: 2 },
        { orderItemId: 2, quantity: 1 },
      ],
    });
  });

  it("refuses one unit too many, and names the line", () => {
    expect(
      checkReturn(available, [
        { orderItemId: 1, quantity: 1 },
        { orderItemId: 2, quantity: 4 },
      ]),
    ).toEqual({ ok: false, problem: "too_many", orderItemId: 2, remaining: 3 });
    expect(checkReturn(available, [{ orderItemId: 3, quantity: 1 }])).toEqual({
      ok: false,
      problem: "too_many",
      orderItemId: 3,
      remaining: 0,
    });
  });

  it("adds up a line that is named twice", () => {
    expect(
      checkReturn(available, [
        { orderItemId: 1, quantity: 2 },
        { orderItemId: 1, quantity: 1 },
      ]),
    ).toMatchObject({ ok: false, problem: "too_many" });
  });

  it("refuses an empty request and lines of other orders", () => {
    expect(checkReturn(available, [])).toMatchObject({
      problem: "nothing_chosen",
    });
    expect(
      checkReturn(available, [{ orderItemId: 1, quantity: 0 }]),
    ).toMatchObject({ problem: "nothing_chosen" });
    expect(
      checkReturn(available, [{ orderItemId: 99, quantity: 1 }]),
    ).toMatchObject({ problem: "unknown_line" });
  });

  it("does not compute with quantities that are no quantities", () => {
    for (const quantity of [-1, 1.5, Number.NaN]) {
      expect(() =>
        checkReturn(available, [{ orderItemId: 1, quantity }]),
      ).toThrow(RangeError);
    }
  });

  it("explains what is left", () => {
    const item = { productName: "Kira 75", variantName: "Đen" };
    expect(tooManyMessage(item, 1)).toBe(
      "Kira 75, Đen: chỉ còn trả được 1 chiếc.",
    );
    expect(tooManyMessage(item, 0)).toBe(
      "Kira 75, Đen: đã nằm hết trong yêu cầu trước.",
    );
  });
});

describe("labels and codes", () => {
  it("names every reason and status in Vietnamese", () => {
    for (const reason of RETURN_REASONS) {
      expect(RETURN_REASON_LABELS[reason]).toBeTruthy();
    }
    for (const status of RETURN_STATUSES) {
      expect(RETURN_STATUS_LABELS[status]).toBeTruthy();
    }
  });

  it("RT + day in Vietnam + 5 characters, never an order code", () => {
    const code = returnCode(
      new Date("2026-12-19T20:00:00Z"),
      Uint8Array.from([0, 1, 31, 32, 255]),
    );
    expect(code).toBe("RT261220-23Z2Z");
    expect(code).toMatch(RETURN_CODE_PATTERN);
    expect(code).not.toMatch(ORDER_CODE_PATTERN);
  });
});
