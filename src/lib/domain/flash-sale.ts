import { formatVnd } from "./money";

/** Flash-sale rules of the admin (PLAN 5.3). Pure functions. */

type Window = { startsAt: number; endsAt: number };

/** One may begin at the very moment the other ends. */
export const windowsOverlap = (a: Window, b: Window): boolean =>
  a.startsAt < b.endsAt && b.startsAt < a.endsAt;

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

/** What is wrong with one line of a flash sale, by form field. */
export function flashItemProblems({
  price,
  salePrice,
  quota,
  sold,
}: {
  /** Normal price of the variant. */
  price: number;
  salePrice: number;
  quota: number;
  sold: number;
}): Partial<Record<"salePrice" | "quota", string>> {
  return {
    ...(salePrice >= price
      ? { salePrice: `Phải thấp hơn giá đang bán ${formatVnd(price)}` }
      : {}),
    ...(quota < sold
      ? { quota: `Đã bán ${sold} suất nên không đặt thấp hơn được` }
      : {}),
  };
}
