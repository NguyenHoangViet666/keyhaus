import { describe, expect, it } from "vitest";

import {
  couponAmounts,
  couponProblems,
  describeCoupon,
  type CouponDraft,
} from "@/lib/domain/coupon";
import { formatVnd } from "@/lib/domain/money";

const draft: CouponDraft = {
  type: "percent",
  value: 10,
  maxDiscount: null,
  startsAt: 10,
  endsAt: 20,
  usageLimit: null,
  usedCount: 3,
};

describe("a coupon somebody wants to save", () => {
  it.each<[string, Partial<CouponDraft>, string[]]>([
    ["10%", {}, []],
    ["1% and 90% are the ends", { value: 90 }, []],
    ["91%", { value: 91 }, ["value"]],
    ["0%", { value: 0 }, ["value"]],
    ["no value", { value: null }, ["value"]],
    ["50.000₫", { type: "fixed", value: 50_000 }, []],
    ["10₫, a percentage by mistake", { type: "fixed" }, ["value"]],
    [
      "free shipping without a value",
      { type: "free_shipping", value: null },
      [],
    ],
    ["ends when it starts", { endsAt: 10 }, ["endsAt"]],
    ["as many uses as there were", { usageLimit: 3 }, []],
    ["fewer uses than there were", { usageLimit: 2 }, ["usageLimit"]],
  ])("%s", (_name, fields, wrong) => {
    expect(Object.keys(couponProblems({ ...draft, ...fields }))).toEqual(wrong);
  });

  it("drops the numbers its type does not use", () => {
    expect(
      couponAmounts({ type: "percent", value: 10, maxDiscount: 5000 }),
    ).toEqual({ value: 10, maxDiscount: 5000 });
    expect(
      couponAmounts({ type: "fixed", value: 5000, maxDiscount: 5000 }),
    ).toEqual({ value: 5000, maxDiscount: null });
    expect(
      couponAmounts({ type: "free_shipping", value: 10, maxDiscount: 5000 }),
    ).toEqual({ value: 0, maxDiscount: null });
  });

  it("says in words what it does", () => {
    const say = (
      type: CouponDraft["type"],
      value: number,
      max: number | null,
    ) => describeCoupon({ type, value, maxDiscount: max });
    expect(say("percent", 10, null)).toBe("Giảm 10%");
    expect(say("percent", 10, 100_000)).toBe(
      `Giảm 10%, tối đa ${formatVnd(100_000)}`,
    );
    expect(say("fixed", 50_000, null)).toBe(`Giảm ${formatVnd(50_000)}`);
    expect(say("free_shipping", 0, null)).toBe("Miễn phí giao hàng");
  });
});
