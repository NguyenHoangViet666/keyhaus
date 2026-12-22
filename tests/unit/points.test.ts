import { describe, expect, it } from "vitest";

import {
  earnedPoints,
  maxUsablePoints,
  pointsChangeOnRefund,
  pointsChangesOnCancel,
  pointsToVnd,
  resolvePointsUse,
} from "@/lib/domain/points";

const rich = { balance: 100_000, afterCoupon: 1_000_000 };

describe("resolvePointsUse (PLAN 6.4)", () => {
  it("takes a request within every limit", () => {
    expect(resolvePointsUse(0, rich)).toEqual({ points: 0, problem: null });
    expect(resolvePointsUse(50, rich)).toEqual({ points: 50, problem: null });
    expect(resolvePointsUse(500, { ...rich, afterCoupon: 100_000 })).toEqual({
      points: 500,
      problem: null,
    });
  });

  it("needs at least 50 points", () => {
    expect(resolvePointsUse(40, rich)).toEqual({
      points: 0,
      problem: "Dùng tối thiểu 50 điểm",
    });
  });

  it("needs a multiple of 10", () => {
    expect(resolvePointsUse(55, rich)).toEqual({
      points: 0,
      problem: "Số điểm dùng phải là bội số của 10",
    });
  });

  it("stops at 50% of the amount after the coupon", () => {
    expect(resolvePointsUse(510, { ...rich, afterCoupon: 100_000 })).toEqual({
      points: 500,
      problem: "Đơn này dùng được tối đa 500 điểm (50.000₫)",
    });
    expect(resolvePointsUse(50, { ...rich, afterCoupon: 9_999 })).toEqual({
      points: 0,
      problem: "Đơn này chưa đủ giá trị để dùng điểm",
    });
  });

  it("stops at the balance", () => {
    expect(resolvePointsUse(100, { ...rich, balance: 87 })).toEqual({
      points: 80,
      problem: "Bạn chỉ có 87 điểm",
    });
    expect(resolvePointsUse(50, { ...rich, balance: 49 })).toEqual({
      points: 0,
      problem: "Bạn chỉ có 49 điểm",
    });
  });

  it("refuses anything that is not a count of points", () => {
    for (const junk of [-10, 50.5, Number.NaN, Infinity]) {
      expect(() => resolvePointsUse(junk, rich)).toThrow(RangeError);
    }
  });
});

describe("maxUsablePoints", () => {
  it.each([
    // balance, after coupon, most
    [350, 2_450_000, 350],
    [357, 2_450_000, 350],
    [100_000, 1_259_000, 6_290],
    [100_000, 10_000, 50],
    [100_000, 9_999, 0],
    [49, 1_000_000, 0],
    [0, 1_000_000, 0],
    [350, 0, 0],
  ])("%i points on %i₫ -> %i", (balance, afterCoupon, most) => {
    expect(maxUsablePoints(balance, afterCoupon)).toBe(most);
    expect(pointsToVnd(most) * 2).toBeLessThanOrEqual(afterCoupon);
  });
});

describe("earnedPoints", () => {
  it("gives 1 point per full 10.000₫ paid for goods", () => {
    expect(earnedPoints(1_259_000, 0)).toBe(125);
    expect(earnedPoints(1_259_000, 10_000)).toBe(124);
    expect(earnedPoints(9_999, 0)).toBe(0);
  });
});

describe("pointsChangesOnCancel", () => {
  it("gives the used points back", () => {
    expect(
      pointsChangesOnCancel({
        balance: 250,
        pointsUsed: 100,
        pointsCredited: 0,
      }),
    ).toEqual([
      {
        reason: "order_cancel_refund",
        delta: 100,
        balanceAfter: 350,
        shortfall: 0,
      },
    ]);
  });

  it("writes nothing for an order without points", () => {
    expect(
      pointsChangesOnCancel({ balance: 250, pointsUsed: 0, pointsCredited: 0 }),
    ).toEqual([]);
  });

  it("also takes back points that were already credited", () => {
    expect(
      pointsChangesOnCancel({
        balance: 20,
        pointsUsed: 100,
        pointsCredited: 125,
      }),
    ).toEqual([
      {
        reason: "order_cancel_refund",
        delta: 100,
        balanceAfter: 120,
        shortfall: 0,
      },
      {
        reason: "order_cancel_revoke",
        delta: -120,
        balanceAfter: 0,
        shortfall: 5,
      },
    ]);
  });
});

describe("pointsChangeOnRefund", () => {
  const order = { pointsEarned: 125, paidForGoods: 1_259_000 };

  it("takes everything back on a full refund", () => {
    expect(
      pointsChangeOnRefund({ ...order, balance: 500, refundAmount: 1_259_000 }),
    ).toEqual({
      reason: "return_revoke",
      delta: -125,
      balanceAfter: 375,
      shortfall: 0,
    });
  });

  it("takes back in proportion to the money", () => {
    expect(
      pointsChangeOnRefund({ ...order, balance: 500, refundAmount: 629_500 }),
    ).toMatchObject({ delta: -62, balanceAfter: 438 });
  });

  it("adds up to the points of the order over several refunds", () => {
    const refunds = [259_000, 500_000, 500_000];
    let refundedBefore = 0;
    let taken = 0;
    for (const refundAmount of refunds) {
      const change = pointsChangeOnRefund({
        ...order,
        balance: 500,
        refundAmount,
        refundedBefore,
      });
      taken -= change?.delta ?? 0;
      refundedBefore += refundAmount;
    }
    expect(taken).toBe(125);
    // Nothing is left to take, whatever is refunded on top.
    expect(
      pointsChangeOnRefund({
        ...order,
        balance: 500,
        refundAmount: 30_000,
        refundedBefore,
      }),
    ).toBeNull();
  });

  it("stops at an empty wallet and says what is missing", () => {
    expect(
      pointsChangeOnRefund({ ...order, balance: 40, refundAmount: 1_259_000 }),
    ).toEqual({
      reason: "return_revoke",
      delta: -40,
      balanceAfter: 0,
      shortfall: 85,
    });
    expect(
      pointsChangeOnRefund({ ...order, balance: 0, refundAmount: 1_259_000 }),
    ).toEqual({
      reason: "return_revoke",
      delta: 0,
      balanceAfter: 0,
      shortfall: 125,
    });
  });

  it("does nothing when no points or no money are involved", () => {
    const change = (
      over: Partial<Parameters<typeof pointsChangeOnRefund>[0]>,
    ) =>
      pointsChangeOnRefund({
        ...order,
        balance: 100,
        refundAmount: 100_000,
        ...over,
      });
    expect(change({ pointsEarned: 0 })).toBeNull();
    expect(change({ refundAmount: 0 })).toBeNull();
    expect(change({ paidForGoods: 0 })).toBeNull();
    // 5.000₫ of 1.259.000₫ is less than one point.
    expect(change({ refundAmount: 5_000 })).toBeNull();
  });
});
