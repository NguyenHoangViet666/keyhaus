import { describe, expect, it } from "vitest";

import { addressLine } from "@/lib/domain/addresses";
import { unitsToReorder } from "@/lib/domain/cart";
import type { CouponTerms } from "@/lib/domain/coupon";
import {
  ORDER_CODE_ALPHABET,
  ORDER_CODE_PATTERN,
  orderCode,
} from "@/lib/domain/order-code";
import {
  lineRefusalMessage,
  quoteText,
  reorderProblem,
  sumUnits,
} from "@/lib/domain/orders";
import {
  computeOrderTotals,
  type OrderItemInput,
  type OrderTotalsInput,
} from "@/lib/domain/pricing";

describe("orderCode (PLAN 3.2)", () => {
  it("KH + day in Vietnam + 5 characters", () => {
    // 20:00 UTC on the 19th is already the 20th in Vietnam.
    const code = orderCode(
      new Date("2026-12-19T20:00:00Z"),
      Uint8Array.from([0, 1, 31, 32, 255]),
    );
    expect(code).toBe("KH261220-23Z2Z");
    expect(code).toMatch(ORDER_CODE_PATTERN);
  });

  it("never uses 0, O, 1 or I", () => {
    expect(ORDER_CODE_ALPHABET).toHaveLength(32);
    expect(ORDER_CODE_ALPHABET).not.toMatch(/[01OI]/);
    for (const bad of ["KH261220-23Z2O", "KH261220-23Z21", "kh261220-23Z2Z"]) {
      expect(bad).not.toMatch(ORDER_CODE_PATTERN);
    }
  });

  it("refuses too little randomness", () => {
    expect(() => orderCode(new Date(), new Uint8Array(4))).toThrow(RangeError);
  });
});

describe("quoteText", () => {
  const NOW = Date.UTC(2026, 11, 22);
  const item = (over: Partial<OrderItemInput> = {}): OrderItemInput => ({
    variantId: 7,
    quantity: 2,
    price: 300_000,
    compareAtPrice: null,
    weightG: 500,
    offer: null,
    ...over,
  });
  const coupon: CouponTerms = {
    code: "CHAOBAN",
    type: "percent",
    value: 10,
    maxDiscount: 100_000,
    minSubtotal: 0,
    startsAt: 0,
    endsAt: NOW * 2,
    usageLimit: null,
    perUserLimit: 1,
    usedCount: 0,
    isActive: true,
    appliesToFlashSale: false,
  };
  const route = { provinceCode: "HN", warehouseProvinceCode: "HY" };
  const quote = (over: Partial<OrderTotalsInput> = {}, code = "CHAOBAN") =>
    quoteText(
      computeOrderTotals({
        items: [item(), item({ variantId: 3, quantity: 1 })],
        now: NOW,
        coupon: { terms: coupon, usedByUser: 0 },
        points: { requested: 100, balance: 500 },
        route,
        ...over,
      }),
      code,
    );

  it("is the same for the same order, whatever the order of the lines", () => {
    expect(quote()).toBe(quote());
    expect(
      quote({ items: [item({ variantId: 3, quantity: 1 }), item()] }),
    ).toBe(quote());
  });

  it("changes with anything the customer pays for or gives up", () => {
    const flash = {
      flashSaleItemId: 1,
      salePrice: 250_000,
      quota: 1,
      sold: 0,
      startsAt: 0,
      endsAt: NOW * 2,
    };
    const second = item({ variantId: 3, quantity: 1 });
    const variants = [
      quote(),
      quote({ items: [item({ price: 301_000 }), second] }),
      quote({ items: [item({ quantity: 3 }), second] }),
      quote({ items: [item({ offer: flash }), second] }),
      quote({ items: [item()] }),
      quote({ points: { requested: 110, balance: 500 } }),
      quote({ points: null }),
      quote({ coupon: null }),
      quote({}, "KHAC"),
      quote({ route: { ...route, provinceCode: "HCM" } }),
    ];
    expect(new Set(variants).size).toBe(variants.length);
  });

  it("notices a flash-sale unit that fell back to the normal price", () => {
    const offer = (sold: number) => ({
      flashSaleItemId: 1,
      salePrice: 250_000,
      quota: 2,
      sold,
      startsAt: 0,
      endsAt: NOW * 2,
    });
    expect(quote({ items: [item({ offer: offer(0) })] })).not.toBe(
      quote({ items: [item({ offer: offer(1) })] }),
    );
  });

  it("a coupon that does not apply is not part of the deal", () => {
    const expired = { terms: { ...coupon, endsAt: NOW }, usedByUser: 0 };
    expect(quote({ coupon: expired })).toBe(quote({ coupon: null }));
  });
});

describe("lineRefusalMessage", () => {
  const variant = {
    productName: "Nordkey N75",
    variantName: "Gateron Yellow / Trắng",
    stock: 2,
  };
  it("names the variant and what is left", () => {
    expect(lineRefusalMessage("not_enough", variant)).toBe(
      "Chỉ còn 2 sản phẩm Nordkey N75, Gateron Yellow / Trắng",
    );
    expect(lineRefusalMessage("sold_out", variant)).toBe(
      "Nordkey N75, Gateron Yellow / Trắng đã hết hàng",
    );
    expect(lineRefusalMessage("discontinued", variant)).toBe(
      "Nordkey N75, Gateron Yellow / Trắng đã ngừng bán",
    );
  });
});

describe("sumUnits", () => {
  it("adds split lines up and sorts by id", () => {
    expect(
      sumUnits([
        { id: 9, quantity: 2 },
        { id: null, quantity: 5 },
        { id: 3, quantity: 1 },
        { id: 9, quantity: 1 },
      ]),
    ).toEqual([
      { id: 3, quantity: 1 },
      { id: 9, quantity: 3 },
    ]);
  });
});

describe("unitsToReorder", () => {
  it("takes what still fits in the line", () => {
    expect(unitsToReorder(0, 2, 50)).toBe(2);
    expect(unitsToReorder(0, 4, 3)).toBe(3);
    expect(unitsToReorder(9, 4, 50)).toBe(1);
    expect(unitsToReorder(2, 1, 2)).toBe(0);
    // The cart may hold more than the stock by now.
    expect(unitsToReorder(5, 1, 2)).toBe(0);
    expect(unitsToReorder(0, 1, 0)).toBe(0);
  });
});

describe("reorderProblem", () => {
  const item = { productName: "Kira 75", variantName: "Đen" };
  const all = { onSale: true, stock: 5, cartFull: false, wanted: 2, added: 2 };

  it("says nothing when everything went in", () => {
    expect(reorderProblem(item, all)).toBeNull();
  });

  it.each([
    [{ onSale: false, added: 0 }, "Kira 75, Đen: đã ngừng bán"],
    [{ stock: 0, added: 0 }, "Kira 75, Đen: hết hàng"],
    [{ cartFull: true, added: 0 }, "Kira 75, Đen: giỏ hàng đã đầy"],
    [{ added: 0 }, "Kira 75, Đen: trong giỏ đã có số lượng tối đa"],
    [{ added: 1 }, "Kira 75, Đen: chỉ thêm được 1 trong 2 chiếc"],
  ])("%o", (change, message) => {
    expect(reorderProblem(item, { ...all, ...change })).toBe(message);
  });
});

describe("addressLine", () => {
  it("street, ward, province", () => {
    expect(
      addressLine({
        street: "12 ngõ 5 Phố Nối",
        ward: "Phường Mỹ Hào",
        provinceName: "Hưng Yên",
      }),
    ).toBe("12 ngõ 5 Phố Nối, Phường Mỹ Hào, Hưng Yên");
  });
});
