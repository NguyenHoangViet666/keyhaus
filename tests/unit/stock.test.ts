import { describe, expect, it } from "vitest";

import { purchaseMode, stockInfo, stockLabel } from "@/lib/domain/stock";

describe("stockInfo", () => {
  it("hides the exact number unless stock is low (<= 5)", () => {
    expect(stockInfo(120)).toEqual({
      level: "in",
      left: null,
      maxQuantity: 10,
    });
    expect(stockInfo(6)).toEqual({ level: "in", left: null, maxQuantity: 6 });
    expect(stockInfo(5)).toEqual({ level: "low", left: 5, maxQuantity: 5 });
  });

  it("is out at zero", () => {
    expect(stockInfo(0)).toEqual({ level: "out", left: null, maxQuantity: 0 });
  });

  it("has a short label for each level", () => {
    expect(stockLabel(stockInfo(50))).toBe("Còn hàng");
    expect(stockLabel(stockInfo(3))).toBe("Còn 3 chiếc");
    expect(stockLabel(stockInfo(0))).toBe("Hết hàng");
  });
});

describe("purchaseMode (DoD: sold-out variant -> 'Báo khi có hàng')", () => {
  it("sells what is in stock and offers the email otherwise", () => {
    expect(purchaseMode(stockInfo(1))).toBe("buy");
    expect(purchaseMode(stockInfo(0))).toBe("notify");
  });
});
