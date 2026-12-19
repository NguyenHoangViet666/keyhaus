/**
 * Number handling for the quantity stepper. Pure functions, no React.
 * Business limits (1–10 per cart line, stock) are passed in by the caller.
 */

/** Whole number between `min` and `max` (inclusive); NaN becomes `min`. */
export function clampQuantity(value: number, min: number, max: number): number {
  const low = Math.ceil(min);
  const high = Math.max(low, Math.floor(max));
  if (!Number.isFinite(value)) return low;
  return Math.min(Math.max(Math.trunc(value), low), high);
}

/**
 * Text typed into the quantity box -> a valid quantity. Only digits count;
 * an empty or junk value falls back to `fallback` (then clamped).
 */
export function parseQuantity(
  raw: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const digits = raw.trim();
  if (!/^\d{1,4}$/.test(digits)) return clampQuantity(fallback, min, max);
  return clampQuantity(Number.parseInt(digits, 10), min, max);
}
