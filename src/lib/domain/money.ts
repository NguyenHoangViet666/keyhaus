/**
 * Money helpers (PLAN 3.2). Amounts are whole VND in a plain `number`:
 * never floats, never thousands. Pure functions, no Next.js imports.
 */

const vndFormatter = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 0,
});

/** Throws unless `amount` is a safe whole number of VND (may be negative). */
export function assertVnd(amount: number): void {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError(`Expected a whole VND amount, got ${amount}`);
  }
}

/** 2450000 -> "2.450.000₫" (vi-VN grouping, no space before the dong sign). */
export function formatVnd(amount: number): string {
  assertVnd(amount);
  return `${vndFormatter.format(amount)}₫`;
}

/** Round down to a multiple of 1.000₫ (percent discounts, PLAN 3.2). */
export function floor1000(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`Expected a finite amount, got ${amount}`);
  }
  return Math.floor(amount / 1000) * 1000;
}

/**
 * Percentage shown on a "-12%" badge for a struck-through price.
 * Display only (never used to compute what the customer pays).
 * Returns 0 when there is no real discount.
 */
export function discountPercent(
  price: number,
  compareAtPrice: number | null | undefined,
): number {
  assertVnd(price);
  if (compareAtPrice == null) return 0;
  assertVnd(compareAtPrice);
  if (compareAtPrice <= 0 || price >= compareAtPrice || price < 0) return 0;
  return Math.max(
    1,
    Math.round(((compareAtPrice - price) * 100) / compareAtPrice),
  );
}
