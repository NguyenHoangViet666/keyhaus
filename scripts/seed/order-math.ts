/**
 * Order arithmetic used to make the seeded order history consistent with the
 * business rules of PLAN 6.2-6.6.
 *
 * TODO(phase-5): the canonical rules live in `src/lib/domain/{pricing,coupon,
 * points,shipping}.ts` from Phase 5 on. When those exist, replace the bodies
 * below with calls to them so there is a single implementation.
 */
import type { CouponType } from "@/lib/domain/enums";
import { getProvince } from "@/lib/geo/provinces";

/** Round a discount down to whole thousands of VND (PLAN 3.2). */
export const floor1000 = (amount: number) => Math.floor(amount / 1000) * 1000;

export const POINT_VALUE_VND = 100;
export const FREE_SHIPPING_THRESHOLD = 1_000_000;

export type SeedCoupon = {
  code: string;
  type: CouponType;
  value: number;
  maxDiscount: number | null;
  minSubtotal: number;
  startsAt: Date;
  endsAt: Date;
  usageLimit: number | null;
  perUserLimit: number;
  appliesToFlashSale: boolean;
};

/** PLAN 6.6: base fee up to 1kg, then a fee per started 500g. */
export function shippingFee(
  provinceCode: string,
  warehouseProvinceCode: string,
  weightG: number,
): number {
  const destination = getProvince(provinceCode);
  const warehouse = getProvince(warehouseProvinceCode);
  const [base, perStep] =
    destination.code === warehouse.code
      ? [20_000, 3_000]
      : destination.region === warehouse.region
        ? [30_000, 5_000]
        : [40_000, 7_000];
  const extraSteps = Math.max(0, Math.ceil((weightG - 1000) / 500));
  return base + extraSteps * perStep;
}

/** PLAN 6.3: coupon discount on the eligible part of the subtotal. */
export function couponDiscount(coupon: SeedCoupon, eligible: number): number {
  if (coupon.type === "percent") {
    const raw = floor1000((eligible * coupon.value) / 100);
    return coupon.maxDiscount === null ? raw : Math.min(raw, coupon.maxDiscount);
  }
  if (coupon.type === "fixed") return Math.min(coupon.value, eligible);
  return 0;
}

/** PLAN 6.4: at least 50 points, multiples of 10, at most 50% of `afterCoupon`. */
export function isValidPointsUse(points: number, afterCoupon: number): boolean {
  if (points === 0) return true;
  return (
    points >= 50 &&
    points % 10 === 0 &&
    points * POINT_VALUE_VND <= Math.floor(afterCoupon / 2)
  );
}

/** PLAN 6.4: 1 point per full 10.000₫ paid for goods (shipping excluded). */
export const pointsEarned = (afterCoupon: number, pointsDiscount: number) =>
  Math.floor((afterCoupon - pointsDiscount) / 10_000);
