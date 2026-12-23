import { describe, expect, it } from "vitest";

import {
  checkAdd,
  checkChange,
  lineProblem,
  lineProblemMessage,
  linesThatFit,
  MAX_CART_LINES,
  mergedQuantity,
  priceChangeMessage,
} from "@/lib/domain/cart";

describe("mergedQuantity (PLAN 6.10)", () => {
  it.each([
    // guest, user, stock, merged
    [1, 2, 50, 3],
    [6, 7, 50, 10],
    [2, 3, 4, 4],
    [1, 1, 1, 1],
    [3, 2, 0, 1],
  ])("%i + %i with %i in stock -> %i", (a, b, stock, merged) => {
    expect(mergedQuantity(a, b, stock)).toBe(merged);
  });
});

describe("linesThatFit", () => {
  it.each([
    // other products in the cart -> what of a, b, c (c put in last) fits
    [0, ["a", "b", "c"]],
    [MAX_CART_LINES - 3, ["a", "b", "c"]],
    [MAX_CART_LINES - 2, ["b", "c"]],
    [MAX_CART_LINES, []],
    // A cart from before there was a limit.
    [MAX_CART_LINES + 5, []],
  ])("with %i products in the cart: %j", (inCart, fits) => {
    expect(linesThatFit(["a", "b", "c"], inCart)).toEqual(fits);
  });
});

describe("checkAdd", () => {
  it("adds to what is in the cart", () => {
    expect(checkAdd(0, 1, 5)).toEqual({ ok: true, quantity: 1 });
    expect(checkAdd(2, 3, 5)).toEqual({ ok: true, quantity: 5 });
    expect(checkAdd(9, 1, 40)).toEqual({ ok: true, quantity: 10 });
  });

  it("adds nothing when all of it does not fit", () => {
    expect(checkAdd(0, 1, 0)).toEqual({
      ok: false,
      message: "Biến thể này vừa hết hàng.",
    });
    expect(checkAdd(0, 4, 3)).toEqual({
      ok: false,
      message: "Chỉ còn 3 chiếc.",
    });
    expect(checkAdd(2, 2, 3)).toEqual({
      ok: false,
      message: "Chỉ còn 3 chiếc, trong giỏ đã có 2.",
    });
    expect(checkAdd(8, 3, 40)).toEqual({
      ok: false,
      message: "Mỗi biến thể mua tối đa 10 chiếc một đơn, trong giỏ đã có 8.",
    });
  });
});

describe("checkChange", () => {
  it("goes up to min(10, stock)", () => {
    expect(checkChange(1, 3, 3)).toEqual({ ok: true, quantity: 3 });
    expect(checkChange(1, 4, 3)).toEqual({
      ok: false,
      message: "Chỉ còn 3 chiếc.",
    });
    expect(checkChange(9, 11, 40)).toEqual({
      ok: false,
      message: "Mỗi biến thể mua tối đa 10 chiếc một đơn.",
    });
    expect(checkChange(1, 2, 0).ok).toBe(false);
  });

  it("always goes down, even while there is still too much", () => {
    expect(checkChange(8, 7, 3)).toEqual({ ok: true, quantity: 7 });
    expect(checkChange(5, 5, 3)).toEqual({ ok: true, quantity: 5 });
    expect(checkChange(2, 1, 0)).toEqual({ ok: true, quantity: 1 });
  });
});

describe("lineProblem", () => {
  const line = { onSale: true, stock: 5, quantity: 2 };

  it("reports the reason that matters most", () => {
    expect(lineProblem(line)).toBeNull();
    expect(lineProblem({ ...line, quantity: 5 })).toBeNull();
    expect(lineProblem({ ...line, quantity: 6 })).toBe("not_enough");
    expect(lineProblem({ ...line, stock: 0 })).toBe("sold_out");
    expect(lineProblem({ onSale: false, stock: 0, quantity: 9 })).toBe(
      "discontinued",
    );
  });

  it("uses the wording of the plan", () => {
    expect(lineProblemMessage("discontinued", 5)).toBe("Sản phẩm ngừng bán");
    expect(lineProblemMessage("sold_out", 0)).toBe("Hết hàng");
    expect(lineProblemMessage("not_enough", 3)).toBe("Chỉ còn 3 chiếc");
    expect(priceChangeMessage(1_090_000, 1_290_000)).toBe(
      "Giá đã thay đổi từ 1.090.000₫ thành 1.290.000₫",
    );
  });
});
