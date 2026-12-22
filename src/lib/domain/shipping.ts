import { getProvince } from "@/lib/geo/provinces";

/**
 * Shipping fee (PLAN 6.6). Pure functions; the warehouse province comes from
 * the caller (`WAREHOUSE_PROVINCE_CODE`).
 */

/** Free shipping from this amount, after the coupon and before points. */
export const FREE_SHIPPING_THRESHOLD = 1_000_000;

const FIRST_BLOCK_G = 1000;
const STEP_G = 500;

export type ShippingZone = "same_province" | "same_region" | "other_region";

/** `base` covers the first kilogram, `perStep` each started 500g after it. */
const RATES: Record<ShippingZone, { base: number; perStep: number }> = {
  same_province: { base: 20_000, perStep: 3_000 },
  same_region: { base: 30_000, perStep: 5_000 },
  other_region: { base: 40_000, perStep: 7_000 },
};

export type ShippingRoute = {
  provinceCode: string;
  warehouseProvinceCode: string;
};

export function shippingZone(route: ShippingRoute): ShippingZone {
  const destination = getProvince(route.provinceCode);
  const warehouse = getProvince(route.warehouseProvinceCode);
  if (destination.code === warehouse.code) return "same_province";
  return destination.region === warehouse.region
    ? "same_region"
    : "other_region";
}

/** What the parcel costs to send, before any free-shipping rule. */
export function baseShippingFee(route: ShippingRoute, weightG: number): number {
  if (!Number.isFinite(weightG) || weightG < 0) {
    throw new RangeError(`Expected a weight in grams, got ${weightG}`);
  }
  const { base, perStep } = RATES[shippingZone(route)];
  const steps = Math.max(0, Math.ceil((weightG - FIRST_BLOCK_G) / STEP_G));
  return base + steps * perStep;
}

export function isFreeShippingAmount(afterCoupon: number): boolean {
  return afterCoupon >= FREE_SHIPPING_THRESHOLD;
}

/** How much more to buy for free shipping; 0 once it is reached. */
export function amountToFreeShipping(afterCoupon: number): number {
  return Math.max(0, FREE_SHIPPING_THRESHOLD - afterCoupon);
}
