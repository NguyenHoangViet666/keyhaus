import type { CouponType } from "./enums";
import { floor1000, formatVnd } from "./money";

/**
 * Coupon rules (PLAN 6.3). Pure functions: the caller reads the coupon and
 * counts this customer's uses, and passes the clock in as epoch milliseconds.
 */

export type CouponTerms = {
  /** Stored UPPERCASE. */
  code: string;
  type: CouponType;
  /** Percent (1-90) or VND, depending on `type`. */
  value: number;
  /** Cap of a percent coupon. */
  maxDiscount: number | null;
  minSubtotal: number;
  startsAt: number;
  endsAt: number;
  usageLimit: number | null;
  perUserLimit: number;
  usedCount: number;
  isActive: boolean;
  appliesToFlashSale: boolean;
};

export type CouponRejection =
  | "not_found"
  | "not_started"
  | "expired"
  | "used_up"
  | "already_used"
  | "below_minimum";

export type CouponCheck =
  { ok: true } | { ok: false; reason: CouponRejection; message: string };

export type CouponContext = {
  now: number;
  /**
   * Uses by this customer that were not reverted. 0 for a guest, who is
   * checked again at checkout, where signing in is required.
   */
  usedByUser: number;
  /** Part of the subtotal the coupon applies to. */
  eligibleSubtotal: number;
  /** Flash-sale amount left out of `eligibleSubtotal`. */
  excludedSubtotal?: number;
};

/** What a code may look like, in the cart and in the admin. */
export const COUPON_CODE_PATTERN = /^[A-Z0-9_-]+$/;

/** " chaoban " -> "CHAOBAN" */
export const normalizeCouponCode = (raw: string): string =>
  raw.trim().toUpperCase();

const reject = (reason: CouponRejection, message: string): CouponCheck => ({
  ok: false,
  reason,
  message,
});

/** The six checks of PLAN 6.3 in order; the first one that fails answers. */
export function checkCoupon(
  coupon: CouponTerms | null,
  { now, usedByUser, eligibleSubtotal, excludedSubtotal = 0 }: CouponContext,
): CouponCheck {
  if (!coupon || !coupon.isActive) {
    return reject("not_found", "Mã giảm giá không tồn tại");
  }
  if (now < coupon.startsAt) {
    return reject("not_started", "Mã chưa đến thời gian sử dụng");
  }
  if (now >= coupon.endsAt) return reject("expired", "Mã đã hết hạn");
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return reject("used_up", "Mã đã hết lượt sử dụng");
  }
  if (usedByUser >= coupon.perUserLimit) {
    return reject("already_used", "Bạn đã dùng mã này rồi");
  }
  if (eligibleSubtotal < coupon.minSubtotal) {
    const missing = formatVnd(coupon.minSubtotal - eligibleSubtotal);
    const note = excludedSubtotal > 0 ? ", không tính hàng flash sale" : "";
    return reject(
      "below_minimum",
      `Đơn tối thiểu ${formatVnd(coupon.minSubtotal)} để dùng mã này (còn thiếu ${missing}${note})`,
    );
  }
  return { ok: true };
}

/** Flash-sale lines only count when the coupon says it applies to them. */
export function couponEligibleSubtotal(
  coupon: Pick<CouponTerms, "appliesToFlashSale">,
  lines: ReadonlyArray<{ lineTotal: number; flashSaleItemId: number | null }>,
): number {
  return lines.reduce(
    (sum, line) =>
      line.flashSaleItemId !== null && !coupon.appliesToFlashSale
        ? sum
        : sum + line.lineTotal,
    0,
  );
}

/** Amount taken off the goods. A free-shipping coupon takes off nothing here. */
export function couponDiscount(
  coupon: Pick<CouponTerms, "type" | "value" | "maxDiscount">,
  eligibleSubtotal: number,
): number {
  switch (coupon.type) {
    case "percent": {
      const discount = floor1000((eligibleSubtotal * coupon.value) / 100);
      return coupon.maxDiscount === null
        ? discount
        : Math.min(discount, coupon.maxDiscount);
    }
    case "fixed":
      return Math.min(coupon.value, eligibleSubtotal);
    case "free_shipping":
      return 0;
  }
}

/** Highest percentage a coupon may take off (PLAN 5.3). */
export const MAX_COUPON_PERCENT = 90;

/** What an admin fills in. */
export type CouponDraft = Pick<
  CouponTerms,
  "type" | "maxDiscount" | "startsAt" | "endsAt" | "usageLimit" | "usedCount"
> & { value: number | null };

/** What is wrong with a coupon somebody wants to save, by form field. */
export function couponProblems(
  coupon: CouponDraft,
): Partial<Record<"value" | "maxDiscount" | "endsAt" | "usageLimit", string>> {
  const { type, value, usageLimit, usedCount } = coupon;
  const problems: ReturnType<typeof couponProblems> = {};
  if (type === "percent") {
    if (value === null || value < 1 || value > MAX_COUPON_PERCENT) {
      problems.value = `Nhập phần trăm từ 1 đến ${MAX_COUPON_PERCENT}`;
    }
  } else if (type === "fixed" && (value === null || value < 1000)) {
    problems.value = "Nhập số tiền giảm, từ 1.000 trở lên";
  }
  if (coupon.endsAt <= coupon.startsAt) {
    problems.endsAt = "Phải sau lúc bắt đầu";
  }
  if (usageLimit !== null && usageLimit < usedCount) {
    problems.usageLimit = `Đã dùng ${usedCount} lượt. Muốn dừng thì tắt mã`;
  }
  return problems;
}

/** Drops the numbers a type of coupon does not use. */
export const couponAmounts = ({
  type,
  value,
  maxDiscount,
}: Pick<CouponDraft, "type" | "value" | "maxDiscount">) => ({
  value: type === "free_shipping" ? 0 : (value ?? 0),
  maxDiscount: type === "percent" ? maxDiscount : null,
});

export const COUPON_TYPE_LABELS: Record<CouponType, string> = {
  percent: "Giảm theo phần trăm",
  fixed: "Giảm số tiền cố định",
  free_shipping: "Miễn phí giao hàng",
};

/** "Giảm 10%, tối đa 100.000₫" */
export function describeCoupon({
  type,
  value,
  maxDiscount,
}: Pick<CouponTerms, "type" | "value" | "maxDiscount">): string {
  if (type === "free_shipping") return "Miễn phí giao hàng";
  if (type === "fixed") return `Giảm ${formatVnd(value)}`;
  return maxDiscount === null
    ? `Giảm ${value}%`
    : `Giảm ${value}%, tối đa ${formatVnd(maxDiscount)}`;
}
