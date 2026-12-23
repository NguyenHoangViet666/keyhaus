import { describe, expect, it } from "vitest";

import type { CouponTerms } from "@/lib/domain/coupon";
import {
  computeOrderTotals,
  priceItem,
  type FlashOffer,
  type OrderItemInput,
  type OrderTotalsInput,
} from "@/lib/domain/pricing";

// PLAN 6.1 (split lines) and 6.2 (order totals).

const START = Date.UTC(2026, 11, 20, 1);
const END = Date.UTC(2026, 11, 20, 7);
const NOW = START + 60_000;

const offer = (over: Partial<FlashOffer> = {}): FlashOffer => ({
  flashSaleItemId: 9,
  salePrice: 220_000,
  quota: 20,
  sold: 3,
  startsAt: START,
  endsAt: END,
  ...over,
});

/** Switch pack: 259.000₫, 220.000₫ in the flash sale. */
const pack = (over: Partial<OrderItemInput> = {}): OrderItemInput => ({
  variantId: 1,
  price: 259_000,
  compareAtPrice: null,
  weightG: 300,
  quantity: 1,
  offer: null,
  ...over,
});

const keyboard = (over: Partial<OrderItemInput> = {}): OrderItemInput => ({
  variantId: 2,
  price: 890_000,
  compareAtPrice: 990_000,
  weightG: 900,
  quantity: 1,
  offer: null,
  ...over,
});

const coupon = (over: Partial<CouponTerms> = {}): CouponTerms => ({
  code: "CHAOBAN",
  type: "percent",
  value: 10,
  maxDiscount: 100_000,
  minSubtotal: 500_000,
  startsAt: START - 1000,
  endsAt: END,
  usageLimit: null,
  perUserLimit: 1,
  usedCount: 0,
  isActive: true,
  appliesToFlashSale: false,
  ...over,
});

const use = (terms: CouponTerms | null, usedByUser = 0) => ({
  terms,
  usedByUser,
});
const route = (provinceCode: string) => ({
  provinceCode,
  warehouseProvinceCode: "HY",
});
const total = (input: Omit<OrderTotalsInput, "now">, now = NOW) =>
  computeOrderTotals({ ...input, now });

describe("priceItem: at most min(quota - sold, 2) units at the sale price", () => {
  const units = (item: OrderItemInput, now = NOW) =>
    priceItem(item, now).map((line) => [
      line.quantity,
      line.unitPrice,
      line.flashSaleItemId,
    ]);

  it.each([
    ["1 unit", 1, offer(), [[1, 220_000, 9]]],
    ["exactly 2 units", 2, offer(), [[2, 220_000, 9]]],
    [
      "over the limit of 2",
      3,
      offer(),
      [
        [2, 220_000, 9],
        [1, 259_000, null],
      ],
    ],
    [
      "over the last unit of the quota",
      2,
      offer({ quota: 20, sold: 19 }),
      [
        [1, 220_000, 9],
        [1, 259_000, null],
      ],
    ],
    ["with the quota sold out", 2, offer({ sold: 20 }), [[2, 259_000, null]]],
    ["without an offer", 4, null, [[4, 259_000, null]]],
  ])("%s", (_label, quantity, item, expected) => {
    expect(units(pack({ quantity, offer: item }))).toEqual(expected);
  });

  it("uses the normal price before the sale and from its end on", () => {
    const item = pack({ quantity: 2, offer: offer() });
    expect(units(item, START - 1)).toEqual([[2, 259_000, null]]);
    expect(units(item, START)).toEqual([[2, 220_000, 9]]);
    expect(units(item, END - 1)).toEqual([[2, 220_000, 9]]);
    expect(units(item, END)).toEqual([[2, 259_000, null]]);
  });

  it("strikes the right price on each half", () => {
    expect(
      priceItem(
        pack({ quantity: 3, compareAtPrice: 300_000, offer: offer() }),
        NOW,
      ),
    ).toEqual([
      {
        variantId: 1,
        unitPrice: 220_000,
        originalPrice: 259_000,
        regularPrice: 259_000,
        flashSaleItemId: 9,
        quantity: 2,
        lineTotal: 440_000,
      },
      {
        variantId: 1,
        unitPrice: 259_000,
        originalPrice: 300_000,
        regularPrice: 259_000,
        flashSaleItemId: null,
        quantity: 1,
        lineTotal: 259_000,
      },
    ]);
  });

  it("refuses a quantity that is not a whole number of 1 or more", () => {
    for (const quantity of [0, -1, 1.5, Number.NaN]) {
      expect(() => priceItem(pack({ quantity }), NOW)).toThrow(RangeError);
    }
  });
});

describe("computeOrderTotals", () => {
  it("is all zeros for an empty cart", () => {
    expect(total({ items: [] })).toEqual({
      lines: [],
      subtotal: 0,
      couponApplied: false,
      couponDiscount: 0,
      afterCoupon: 0,
      pointsUsed: 0,
      pointsDiscount: 0,
      shippingFee: null,
      total: 0,
      pointsEarned: 0,
      warnings: [],
    });
  });

  it("applies coupon, points and shipping in that order", () => {
    // 890.000 + 2 x 259.000 = 1.408.000; -100.000 (10% capped) = 1.308.000;
    // -350 points = -35.000; free shipping because 1.308.000 >= 1.000.000.
    expect(
      total({
        items: [keyboard(), pack({ quantity: 2 })],
        coupon: use(coupon()),
        points: { requested: 350, balance: 350 },
        route: route("HCM"),
      }),
    ).toMatchObject({
      subtotal: 1_408_000,
      couponApplied: true,
      couponDiscount: 100_000,
      afterCoupon: 1_308_000,
      pointsUsed: 350,
      pointsDiscount: 35_000,
      shippingFee: 0,
      total: 1_273_000,
      pointsEarned: 127,
      warnings: [],
    });
  });

  it("charges shipping by total weight when the order is below 1.000.000₫", () => {
    // 900g + 300g = 1.200g: one step of 500g above the first kilogram.
    const items = [keyboard(), pack()];
    const off = coupon({ value: 15, maxDiscount: null });
    expect(
      total({ items, coupon: use(off), route: route("HCM") }),
    ).toMatchObject({
      subtotal: 1_149_000,
      couponDiscount: 172_000,
      afterCoupon: 977_000,
      shippingFee: 47_000,
      total: 1_024_000,
      pointsEarned: 97,
    });
  });

  it("decides free shipping after the coupon and before the points", () => {
    const items = [keyboard({ price: 1_000_000 })];
    const at = (input: Partial<OrderTotalsInput>) =>
      total({ items, route: route("HN"), ...input }).shippingFee;
    expect(at({})).toBe(0);
    // Points bring what is paid to 965.000₫: shipping stays free.
    expect(at({ points: { requested: 350, balance: 350 } })).toBe(0);
    // The coupon brings the order itself to 900.000₫: shipping is charged.
    expect(at({ coupon: use(coupon()) })).toBe(30_000);
  });

  it("leaves shipping open, and out of the total, without an address", () => {
    expect(total({ items: [keyboard()] })).toMatchObject({
      shippingFee: null,
      total: 890_000,
    });
    // Known without an address when it is free anyway.
    expect(total({ items: [keyboard({ quantity: 2 })] }).shippingFee).toBe(0);
  });

  it("ships free with a free_shipping coupon and takes nothing else off", () => {
    const freeship = coupon({
      code: "FREESHIP",
      type: "free_shipping",
      value: 0,
      maxDiscount: null,
      minSubtotal: 0,
    });
    for (const place of [null, route("HCM")]) {
      expect(
        total({ items: [pack()], coupon: use(freeship), route: place }),
      ).toMatchObject({
        couponApplied: true,
        couponDiscount: 0,
        shippingFee: 0,
        total: 259_000,
      });
    }
  });

  it("leaves a free_shipping coupon out of an order that ships free anyway", () => {
    const freeship = use(
      coupon({ type: "free_shipping", value: 0, minSubtotal: 0 }),
    );
    const at = (price: number) =>
      total({
        items: [keyboard({ price })],
        coupon: freeship,
        route: route("HCM"),
      });
    const enough = at(1_000_000);
    expect(enough).toMatchObject({
      couponApplied: false,
      shippingFee: 0,
      total: 1_000_000,
    });
    expect(enough.warnings).toEqual([
      {
        code: "coupon_not_needed",
        message: "Đơn đã được miễn phí giao hàng nên chưa cần dùng mã này",
      },
    ]);
    // One dong less and it is worth something again.
    expect(at(999_999)).toMatchObject({
      couponApplied: true,
      shippingFee: 0,
      warnings: [],
    });
    // What is wrong with the code comes first.
    expect(
      total({
        items: [keyboard({ price: 1_000_000 })],
        coupon: use(coupon({ type: "free_shipping", isActive: false })),
      }).warnings,
    ).toMatchObject([{ code: "coupon_rejected", reason: "not_found" }]);
  });

  describe("flash-sale lines", () => {
    const items = [keyboard(), pack({ quantity: 3, offer: offer() })];

    it("splits the line and says so", () => {
      const result = total({ items });
      expect(result.lines).toHaveLength(3);
      expect(result.subtotal).toBe(890_000 + 2 * 220_000 + 259_000);
      expect(result.warnings).toEqual([
        {
          code: "flash_sale_split",
          variantId: 1,
          flashUnits: 2,
          regularUnits: 1,
        },
      ]);
    });

    it("do not count for a coupon, only their normal-price part does", () => {
      const off = coupon({ maxDiscount: null });
      expect(total({ items, coupon: use(off) }).couponDiscount).toBe(114_000);
      expect(
        total({
          items,
          coupon: use({ ...off, appliesToFlashSale: true }),
        }).couponDiscount,
      ).toBe(158_000);
    });

    it("do not help to reach the minimum of a coupon", () => {
      const result = total({
        items: [pack({ quantity: 2, offer: offer() })],
        coupon: use(coupon({ minSubtotal: 300_000 })),
      });
      expect(result).toMatchObject({ couponApplied: false, total: 440_000 });
      expect(result.warnings).toEqual([
        {
          code: "coupon_rejected",
          reason: "below_minimum",
          message:
            "Đơn tối thiểu 300.000₫ để dùng mã này (còn thiếu 300.000₫, không tính hàng flash sale)",
        },
      ]);
    });
  });

  it("goes on without a coupon that cannot be used", () => {
    for (const [given, reason] of [
      [use(null), "not_found"],
      [use(coupon({ endsAt: NOW })), "expired"],
      [use(coupon(), 1), "already_used"],
      [use(coupon({ minSubtotal: 900_000 })), "below_minimum"],
    ] as const) {
      const result = total({ items: [keyboard()], coupon: given });
      expect(result).toMatchObject({
        couponApplied: false,
        couponDiscount: 0,
        total: 890_000,
      });
      expect(result.warnings).toMatchObject([
        { code: "coupon_rejected", reason },
      ]);
    }
  });

  it("measures the 50% points limit after the coupon", () => {
    const input = {
      items: [keyboard({ price: 1_000_000 })],
      points: { requested: 4_600, balance: 9_000 },
    };
    expect(total(input)).toMatchObject({ pointsUsed: 4_600, warnings: [] });
    const reduced = total({ ...input, coupon: use(coupon()) });
    expect(reduced).toMatchObject({
      afterCoupon: 900_000,
      pointsUsed: 4_500,
      pointsDiscount: 450_000,
      total: 450_000,
      pointsEarned: 45,
    });
    expect(reduced.warnings).toEqual([
      {
        code: "points_adjusted",
        message: "Đơn này dùng được tối đa 4.500 điểm (450.000₫)",
      },
    ]);
  });

  it("refuses the same variant twice: it would double the flash allowance", () => {
    expect(() =>
      total({ items: [pack({ offer: offer() }), pack({ offer: offer() })] }),
    ).toThrow("listed twice");
  });

  // Every combination against the formula of PLAN 6.2, written out by hand.
  const coupons = {
    none: null,
    percent: use(coupon()),
    fixed: use(coupon({ type: "fixed", value: 50_000, maxDiscount: null })),
    freeship: use(coupon({ type: "free_shipping", value: 0 })),
    rejected: use(coupon({ isActive: false })),
  };
  const discounts = {
    none: 0,
    percent: 89_000,
    fixed: 50_000,
    freeship: 0,
    rejected: 0,
  };
  const fees = { none: 0, HY: 20_000, HN: 30_000, HCM: 40_000 };
  const combinations = Object.keys(coupons).flatMap((c) =>
    [0, 100, 350].flatMap((points) =>
      Object.keys(fees).map(
        (place) =>
          [
            c as keyof typeof coupons,
            points,
            place as keyof typeof fees,
          ] as const,
      ),
    ),
  );

  it.each(combinations)("coupon %s, %i points, to %s", (c, points, place) => {
    const result = total({
      items: [keyboard()],
      coupon: coupons[c],
      points: { requested: points, balance: 350 },
      route: place === "none" ? null : route(place),
    });
    const afterCoupon = 890_000 - discounts[c];
    const fee = c === "freeship" ? 0 : fees[place];
    expect(result.couponDiscount).toBe(discounts[c]);
    expect(result.shippingFee).toBe(
      place === "none" && c !== "freeship" ? null : fee,
    );
    expect(result.total).toBe(afterCoupon - points * 100 + fee);
    expect(result.pointsEarned).toBe(
      Math.floor((afterCoupon - points * 100) / 10_000),
    );
    expect(result.warnings).toHaveLength(c === "rejected" ? 1 : 0);
  });
});
