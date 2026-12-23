import { formatVnd } from "./money";

/** Flash-sale rules of the admin (PLAN 5.3). Pure functions. */

type Window = { startsAt: number; endsAt: number };

/** One may begin at the very moment the other ends. */
export const windowsOverlap = (a: Window, b: Window): boolean =>
  a.startsAt < b.endsAt && b.startsAt < a.endsAt;

export type FlashSalePhase = "off" | "upcoming" | "running" | "ended";

export function flashSalePhase(
  sale: Window & { isActive: boolean },
  now: number,
): FlashSalePhase {
  if (now >= sale.endsAt) return "ended";
  if (!sale.isActive) return "off";
  return now < sale.startsAt ? "upcoming" : "running";
}

export const FLASH_SALE_PHASE_LABELS: Record<FlashSalePhase, string> = {
  off: "Đang tắt",
  upcoming: "Sắp tới",
  running: "Đang chạy",
  ended: "Đã kết thúc",
};

/**
 * A flash sale replaces the price while it runs (PLAN 6.1), so a normal price
 * at or below it would make the "sale" the dearer one. `salePrice` is the
 * highest one among the sales of the variant that have not ended.
 */
export function priceUnderFlashSale(
  price: number,
  salePrice: number | undefined,
): string | null {
  return salePrice !== undefined && price <= salePrice
    ? `Phải cao hơn giá flash sale ${formatVnd(salePrice)}. Muốn thấp hơn thì sửa flash sale trước`
    : null;
}
