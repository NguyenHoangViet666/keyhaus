import type { LineProblem } from "./cart";
import type { OrderTotals } from "./pricing";

/** Small rules around placing and undoing an order. Pure functions. */

/**
 * Everything the customer agrees to when pressing "Đặt hàng", as one string:
 * units and prices, the coupon, the points, shipping and the total. The
 * checkout page sends back a hash of it, never an amount. When the order code
 * comes to another string, something changed and the customer is asked again.
 */
export function quoteText(
  totals: OrderTotals,
  couponCode: string | null,
): string {
  const lines = totals.lines
    .map((line) => [line.variantId, line.unitPrice, line.quantity])
    .sort(
      ([a = 0, priceA = 0], [b = 0, priceB = 0]) => a - b || priceA - priceB,
    );
  return JSON.stringify([
    lines,
    totals.couponApplied ? couponCode : null,
    totals.couponDiscount,
    totals.pointsUsed,
    totals.shippingFee,
    totals.total,
  ]);
}

/** Why a line stops the order, naming the variant (PLAN 6.7). */
export function lineRefusalMessage(
  problem: LineProblem,
  item: { productName: string; variantName: string; stock: number },
): string {
  const name = `${item.productName}, ${item.variantName}`;
  switch (problem) {
    case "discontinued":
      return `${name} đã ngừng bán`;
    case "sold_out":
      return `${name} đã hết hàng`;
    case "not_enough":
      return `Chỉ còn ${item.stock} sản phẩm ${name}`;
  }
}

/**
 * "Mua lại": why a line of an old order did not go into the cart completely.
 * null when all of it did.
 */
export function reorderProblem(
  item: { productName: string; variantName: string },
  result: {
    /** The variant and its product are both on sale. */
    onSale: boolean;
    stock: number;
    /** The cart already holds as many different variants as it can. */
    cartFull: boolean;
    wanted: number;
    added: number;
  },
): string | null {
  const { onSale, stock, cartFull, wanted, added } = result;
  const name = `${item.productName}, ${item.variantName}`;
  if (!onSale) return `${name}: đã ngừng bán`;
  if (stock <= 0) return `${name}: hết hàng`;
  if (cartFull) return `${name}: giỏ hàng đã đầy`;
  if (added >= wanted) return null;
  return added === 0
    ? `${name}: trong giỏ đã có số lượng tối đa`
    : `${name}: chỉ thêm được ${added} trong ${wanted} chiếc`;
}

export type UnitCount = { id: number; quantity: number };

/**
 * Adds up order lines per id, lowest id first: rows are always locked in that
 * order so two orders never wait for each other (PLAN 6.7). Lines without an
 * id (no flash sale) are left out.
 */
export function sumUnits(
  lines: ReadonlyArray<{ id: number | null; quantity: number }>,
): UnitCount[] {
  const units = new Map<number, number>();
  for (const { id, quantity } of lines) {
    if (id !== null) units.set(id, (units.get(id) ?? 0) + quantity);
  }
  return [...units]
    .map(([id, quantity]) => ({ id, quantity }))
    .sort((a, b) => a.id - b.id);
}
