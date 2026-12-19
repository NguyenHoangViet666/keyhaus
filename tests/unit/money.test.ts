import { describe, expect, it } from "vitest";

import {
  assertVnd,
  discountPercent,
  floor1000,
  formatVnd,
} from "@/lib/domain/money";

describe("formatVnd (PLAN 3.2)", () => {
  it("groups thousands with dots and appends the dong sign", () => {
    expect(formatVnd(2_450_000)).toBe("2.450.000₫");
    expect(formatVnd(150_000)).toBe("150.000₫");
    expect(formatVnd(1_000)).toBe("1.000₫");
    expect(formatVnd(999)).toBe("999₫");
    expect(formatVnd(0)).toBe("0₫");
  });

  it("formats negative amounts (refunds, adjustments)", () => {
    expect(formatVnd(-50_000)).toBe("-50.000₫");
  });

  it("rejects fractions and non-finite values", () => {
    expect(() => formatVnd(1500.5)).toThrow(RangeError);
    expect(() => formatVnd(Number.NaN)).toThrow(RangeError);
    expect(() => formatVnd(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("assertVnd", () => {
  it("accepts safe integers only", () => {
    expect(() => assertVnd(0)).not.toThrow();
    expect(() => assertVnd(4_500_000)).not.toThrow();
    expect(() => assertVnd(0.1)).toThrow(RangeError);
    expect(() => assertVnd(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});

describe("floor1000 (PLAN 3.2)", () => {
  it("rounds down to the nearest 1.000₫", () => {
    expect(floor1000(123_456)).toBe(123_000);
    expect(floor1000(99_999)).toBe(99_000);
    expect(floor1000(1_000)).toBe(1_000);
    expect(floor1000(999)).toBe(0);
    expect(floor1000(0)).toBe(0);
  });

  it("handles the fractional results of percent maths", () => {
    // 10% of 1.234.567₫ = 123.456,7₫ -> 123.000₫
    expect(floor1000((1_234_567 * 10) / 100)).toBe(123_000);
  });

  it("rejects non-finite input", () => {
    expect(() => floor1000(Number.NaN)).toThrow(RangeError);
  });
});

describe("discountPercent", () => {
  it("returns the rounded saving against the compare-at price", () => {
    expect(discountPercent(1_590_000, 1_990_000)).toBe(20);
    expect(discountPercent(890_000, 1_000_000)).toBe(11);
    expect(discountPercent(500_000, 1_000_000)).toBe(50);
  });

  it("never shows 0% for a real but tiny discount", () => {
    expect(discountPercent(999_000, 1_000_000)).toBe(1);
  });

  it("returns 0 without a real discount", () => {
    expect(discountPercent(1_000_000, null)).toBe(0);
    expect(discountPercent(1_000_000, undefined)).toBe(0);
    expect(discountPercent(1_000_000, 1_000_000)).toBe(0);
    expect(discountPercent(1_200_000, 1_000_000)).toBe(0);
    expect(discountPercent(1_000, 0)).toBe(0);
  });

  it("rejects non-integer amounts", () => {
    expect(() => discountPercent(1.5, 2)).toThrow(RangeError);
    expect(() => discountPercent(1, 2.5)).toThrow(RangeError);
  });
});
