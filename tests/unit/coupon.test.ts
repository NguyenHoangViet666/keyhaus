import { describe, expect, it } from "vitest";

import {
  checkCoupon,
  couponDiscount,
  couponEligibleSubtotal,
  normalizeCouponCode,
  type CouponTerms,
} from "@/lib/domain/coupon";

const START = Date.UTC(2026, 11, 1);
const END = Date.UTC(2027, 0, 1);
const NOW = Date.UTC(2026, 11, 20);

const coupon = (over: Partial<CouponTerms> = {}): CouponTerms => ({
  code: "CHAOBAN",
  type: "percent",
  value: 10,
  maxDiscount: 100_000,
  minSubtotal: 500_000,
  startsAt: START,
  endsAt: END,
  usageLimit: 100,
  perUserLimit: 1,
  usedCount: 0,
  isActive: true,
  appliesToFlashSale: false,
  ...over,
});

const context = (over: Partial<Parameters<typeof checkCoupon>[1]> = {}) => ({
  now: NOW,
  usedByUser: 0,
  eligibleSubtotal: 500_000,
  ...over,
});

describe("checkCoupon (PLAN 6.3)", () => {
  it("accepts a valid coupon, also right at the minimum", () => {
    expect(checkCoupon(coupon(), context())).toEqual({ ok: true });
  });

  it("explains each refusal with the wording of the plan", () => {
    const message = (
      terms: CouponTerms | null,
      over: Parameters<typeof context>[0] = {},
    ) => {
      const check = checkCoupon(terms, context(over));
      return check.ok ? null : [check.reason, check.message];
    };
    expect(message(null)).toEqual(["not_found", "Mã giảm giá không tồn tại"]);
    expect(message(coupon({ isActive: false }))).toEqual([
      "not_found",
      "Mã giảm giá không tồn tại",
    ]);
    expect(message(coupon(), { now: START - 1 })).toEqual([
      "not_started",
      "Mã chưa đến thời gian sử dụng",
    ]);
    expect(message(coupon(), { now: END })).toEqual([
      "expired",
      "Mã đã hết hạn",
    ]);
    expect(message(coupon({ usageLimit: 3, usedCount: 3 }))).toEqual([
      "used_up",
      "Mã đã hết lượt sử dụng",
    ]);
    expect(message(coupon(), { usedByUser: 1 })).toEqual([
      "already_used",
      "Bạn đã dùng mã này rồi",
    ]);
    expect(message(coupon(), { eligibleSubtotal: 380_000 })).toEqual([
      "below_minimum",
      "Đơn tối thiểu 500.000₫ để dùng mã này (còn thiếu 120.000₫)",
    ]);
    expect(
      message(coupon(), {
        eligibleSubtotal: 380_000,
        excludedSubtotal: 1_000_000,
      }),
    ).toEqual([
      "below_minimum",
      "Đơn tối thiểu 500.000₫ để dùng mã này (còn thiếu 120.000₫, không tính hàng flash sale)",
    ]);
  });

  it("answers with the first failing check when several fail", () => {
    // Starts with everything wrong, then repairs one check at a time.
    let terms = coupon({
      isActive: false,
      startsAt: NOW + 2,
      endsAt: NOW + 1,
      usageLimit: 1,
      usedCount: 1,
    });
    let given = context({ usedByUser: 9, eligibleSubtotal: 0 });
    const reasons: string[] = [];
    const record = () => {
      const check = checkCoupon(terms, given);
      reasons.push(check.ok ? "ok" : check.reason);
    };
    record();
    terms = { ...terms, isActive: true };
    record();
    terms = { ...terms, startsAt: START, endsAt: NOW };
    record();
    terms = { ...terms, endsAt: END };
    record();
    terms = { ...terms, usageLimit: null };
    record();
    given = { ...given, usedByUser: 0 };
    record();
    given = { ...given, eligibleSubtotal: 500_000 };
    record();
    expect(reasons).toEqual([
      "not_found",
      "not_started",
      "expired",
      "used_up",
      "already_used",
      "below_minimum",
      "ok",
    ]);
  });

  it("is valid from starts_at up to, not including, ends_at", () => {
    expect(checkCoupon(coupon(), context({ now: START })).ok).toBe(true);
    expect(checkCoupon(coupon(), context({ now: END - 1 })).ok).toBe(true);
  });

  it("allows up to per_user_limit uses and the last of usage_limit", () => {
    const twice = coupon({ perUserLimit: 2, usageLimit: 3, usedCount: 2 });
    expect(checkCoupon(twice, context({ usedByUser: 1 })).ok).toBe(true);
    expect(checkCoupon(twice, context({ usedByUser: 2 })).ok).toBe(false);
  });
});

describe("couponEligibleSubtotal", () => {
  const lines = [
    { lineTotal: 1_090_000, flashSaleItemId: 9 },
    { lineTotal: 1_290_000, flashSaleItemId: null },
    { lineTotal: 200_000, flashSaleItemId: null },
  ];

  it("leaves flash-sale lines out unless the coupon applies to them", () => {
    expect(couponEligibleSubtotal(coupon(), lines)).toBe(1_490_000);
    expect(
      couponEligibleSubtotal(coupon({ appliesToFlashSale: true }), lines),
    ).toBe(2_580_000);
    expect(couponEligibleSubtotal(coupon(), [])).toBe(0);
  });
});

describe("couponDiscount", () => {
  it("rounds a percentage down to whole thousands", () => {
    const uncapped = coupon({ maxDiscount: null });
    expect(couponDiscount(uncapped, 1_234_567)).toBe(123_000);
    expect(couponDiscount(uncapped, 999_999)).toBe(99_000);
    expect(couponDiscount(uncapped, 9_999)).toBe(0);
    expect(couponDiscount({ ...uncapped, value: 15 }, 990_000)).toBe(148_000);
  });

  it("caps a percentage at max_discount", () => {
    expect(couponDiscount(coupon(), 1_500_000)).toBe(100_000);
    expect(couponDiscount(coupon(), 1_000_000)).toBe(100_000);
    expect(couponDiscount(coupon(), 990_000)).toBe(99_000);
  });

  it("never takes a fixed amount above the eligible part", () => {
    const fixed = coupon({ type: "fixed", value: 50_000, maxDiscount: null });
    expect(couponDiscount(fixed, 800_000)).toBe(50_000);
    expect(couponDiscount(fixed, 30_000)).toBe(30_000);
    expect(couponDiscount(fixed, 0)).toBe(0);
  });

  it("takes nothing off the goods for free shipping", () => {
    expect(
      couponDiscount(coupon({ type: "free_shipping", value: 0 }), 900_000),
    ).toBe(0);
  });
});

describe("normalizeCouponCode", () => {
  it("trims and uppercases", () => {
    expect(normalizeCouponCode("  chaoBan ")).toBe("CHAOBAN");
  });
});
