import { describe, expect, it } from "vitest";

import {
  amountToFreeShipping,
  baseShippingFee,
  isFreeShippingAmount,
  shippingZone,
} from "@/lib/domain/shipping";

const from = (provinceCode: string) => ({
  provinceCode,
  warehouseProvinceCode: "HY",
});

describe("shippingZone", () => {
  it.each([
    ["HY", "same_province"],
    ["HN", "same_region"],
    ["HT", "same_region"],
    ["DNG", "other_region"],
    ["HCM", "other_region"],
  ])("Hưng Yên to %s is %s", (code, zone) => {
    expect(shippingZone(from(code))).toBe(zone);
  });

  it("refuses an unknown province", () => {
    expect(() => shippingZone(from("XX"))).toThrow("Unknown province code");
  });
});

describe("baseShippingFee (PLAN 6.6)", () => {
  it.each([
    // province, grams, fee
    ["HY", 0, 20_000],
    ["HY", 800, 20_000],
    ["HY", 1000, 20_000],
    ["HY", 1500, 23_000],
    ["HY", 1501, 26_000],
    ["HN", 1000, 30_000],
    ["HN", 1001, 35_000],
    ["HN", 1500, 35_000],
    ["HN", 2000, 40_000],
    ["HCM", 1000, 40_000],
    ["HCM", 1600, 54_000],
    ["DNG", 3200, 75_000],
  ])("%s, %ig -> %i₫", (code, weight, fee) => {
    expect(baseShippingFee(from(code), weight)).toBe(fee);
  });

  it("depends on where the warehouse is", () => {
    const route = { provinceCode: "HCM", warehouseProvinceCode: "HCM" };
    expect(baseShippingFee(route, 500)).toBe(20_000);
  });

  it("refuses a weight that is not one", () => {
    expect(() => baseShippingFee(from("HN"), -1)).toThrow(RangeError);
    expect(() => baseShippingFee(from("HN"), Number.NaN)).toThrow(RangeError);
  });
});

describe("free shipping from 1.000.000₫", () => {
  it("starts exactly at the threshold", () => {
    expect(isFreeShippingAmount(999_999)).toBe(false);
    expect(isFreeShippingAmount(1_000_000)).toBe(true);
  });

  it("tells how much is missing", () => {
    expect(amountToFreeShipping(850_000)).toBe(150_000);
    expect(amountToFreeShipping(1_000_000)).toBe(0);
    expect(amountToFreeShipping(2_000_000)).toBe(0);
  });
});
