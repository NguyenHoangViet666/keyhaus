import { formatVnd } from "./money";
import { MAX_QUANTITY_PER_LINE } from "./stock";

/** Cart rules (PLAN 5.4, 6.10). Pure functions. */

/** Different variants in one cart. */
export const MAX_CART_LINES = 50;

/** Most units one line can hold right now. */
const lineLimit = (stock: number) => Math.min(MAX_QUANTITY_PER_LINE, stock);

/**
 * Quantity of a variant that is in both carts when they are merged: the sum,
 * capped at `min(10, stock)`. A sold-out variant keeps one unit, because the
 * customer decides what leaves the cart, not the merge.
 */
export function mergedQuantity(a: number, b: number, stock: number): number {
  return Math.max(1, Math.min(a + b, lineLimit(stock)));
}

/**
 * The part of `lines` (oldest first) that still fits into a cart which holds
 * `inCart` other products. What was put in last goes first.
 */
export const linesThatFit = <T>(
  lines: ReadonlyArray<T>,
  inCart: number,
): T[] => {
  const room = Math.max(0, MAX_CART_LINES - inCart);
  return lines.slice(Math.max(0, lines.length - room));
};

export type QuantityCheck =
  { ok: true; quantity: number } | { ok: false; message: string };

function overLimit(stock: number, inCart: number): QuantityCheck {
  const already = inCart > 0 ? `, trong giỏ đã có ${inCart}` : "";
  return {
    ok: false,
    message:
      stock < MAX_QUANTITY_PER_LINE
        ? `Chỉ còn ${stock} chiếc${already}.`
        : `Mỗi biến thể mua tối đa ${MAX_QUANTITY_PER_LINE} chiếc một đơn${already}.`,
  };
}

const SOLD_OUT = "Biến thể này vừa hết hàng.";

/** "Thêm vào giỏ": all of the units fit, or none is added. */
export function checkAdd(
  inCart: number,
  adding: number,
  stock: number,
): QuantityCheck {
  if (stock <= 0) return { ok: false, message: SOLD_OUT };
  const quantity = inCart + adding;
  return quantity <= lineLimit(stock)
    ? { ok: true, quantity }
    : overLimit(stock, inCart);
}

/**
 * "Mua lại": as many units of an old order as still fit in the cart line.
 * Unlike `checkAdd` it takes a part, and the customer is told how many.
 */
export function unitsToReorder(
  inCart: number,
  wanted: number,
  stock: number,
): number {
  return Math.max(0, Math.min(wanted, lineLimit(stock) - inCart));
}

/** New quantity of a line. Going down is always allowed. */
export function checkChange(
  current: number,
  next: number,
  stock: number,
): QuantityCheck {
  if (next <= current) return { ok: true, quantity: next };
  if (stock <= 0) return { ok: false, message: SOLD_OUT };
  return next <= lineLimit(stock)
    ? { ok: true, quantity: next }
    : overLimit(stock, 0);
}

/** Why a line cannot be ordered as it stands. */
export type LineProblem = "discontinued" | "sold_out" | "not_enough";

export function lineProblem(line: {
  /** The variant and its product are both on sale. */
  onSale: boolean;
  stock: number;
  quantity: number;
}): LineProblem | null {
  if (!line.onSale) return "discontinued";
  if (line.stock <= 0) return "sold_out";
  return line.quantity > line.stock ? "not_enough" : null;
}

export function lineProblemMessage(
  problem: LineProblem,
  stock: number,
): string {
  switch (problem) {
    case "discontinued":
      return "Sản phẩm ngừng bán";
    case "sold_out":
      return "Hết hàng";
    case "not_enough":
      return `Chỉ còn ${stock} chiếc`;
  }
}

export const priceChangeMessage = (from: number, to: number): string =>
  `Giá đã thay đổi từ ${formatVnd(from)} thành ${formatVnd(to)}`;
