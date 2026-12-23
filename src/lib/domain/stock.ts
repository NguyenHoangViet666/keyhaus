import type { InventoryReason } from "./enums";

/** What the storefront says about stock (PLAN 6.7, 8.1). Pure functions. */

/** `stock <= 5` is "running low" everywhere (PLAN 6.7). */
export const LOW_STOCK_THRESHOLD = 5;

/** Most units of one variant in a cart line (PLAN 5.4). */
export const MAX_QUANTITY_PER_LINE = 10;

export type StockLevel = "in" | "low" | "out";

/**
 * Public view of a stock number: the exact count is only told when it is
 * low, so the storefront never leaks how much the warehouse holds (PLAN 3.2).
 */
export type StockInfo = {
  level: StockLevel;
  /** Units left, only when `level` is "low". */
  left: number | null;
  /** Upper bound of the quantity picker. */
  maxQuantity: number;
};

export function stockInfo(stock: number): StockInfo {
  if (stock <= 0) return { level: "out", left: null, maxQuantity: 0 };
  const maxQuantity = Math.min(MAX_QUANTITY_PER_LINE, stock);
  if (stock <= LOW_STOCK_THRESHOLD) {
    return { level: "low", left: stock, maxQuantity };
  }
  return { level: "in", left: null, maxQuantity };
}

/** "Còn hàng", "Còn 3 chiếc", "Hết hàng". */
export function stockLabel(info: StockInfo): string {
  if (info.level === "out") return "Hết hàng";
  if (info.level === "low") return `Còn ${info.left} chiếc`;
  return "Còn hàng";
}

/**
 * The main button of the product page: sell it, or offer the back-in-stock
 * email when the chosen variant is sold out (PLAN 8.1).
 */
export type PurchaseMode = "buy" | "notify";

export function purchaseMode(info: StockInfo): PurchaseMode {
  return info.level === "out" ? "notify" : "buy";
}

export const INVENTORY_REASON_LABELS: Record<InventoryReason, string> = {
  initial: "Tồn ban đầu",
  restock: "Nhập hàng",
  order: "Khách đặt",
  order_cancel: "Đơn hủy",
  return: "Khách trả",
  adjustment: "Điều chỉnh",
};

/** Reasons a person picks by hand (PLAN 6.7); the rest belong to orders. */
export const MANUAL_REASONS = ["restock", "adjustment"] as const;
export type ManualReason = (typeof MANUAL_REASONS)[number];
