import type { PointReason } from "./enums";
import { formatVnd } from "./money";

/** Reward points (PLAN 6.4). Pure functions; the ledger is written elsewhere. */

/** 1 point pays 100₫. */
export const POINT_VALUE_VND = 100;
/** 1 point is earned per full 10.000₫ paid for goods. */
export const VND_PER_EARNED_POINT = 10_000;
export const MIN_POINTS_TO_USE = 50;
export const POINTS_STEP = 10;

const countFormatter = new Intl.NumberFormat("vi-VN");

/** 4500 -> "4.500 điểm" */
export const formatPoints = (points: number): string =>
  `${countFormatter.format(points)} điểm`;

/** Lines of the points history. */
export const POINT_REASON_LABELS: Record<PointReason, string> = {
  order_earned: "Tích điểm đơn đã giao",
  order_redeemed: "Dùng điểm khi đặt hàng",
  order_cancel_refund: "Hoàn điểm đơn hủy",
  order_cancel_revoke: "Thu hồi điểm đơn hủy",
  return_revoke: "Thu hồi điểm hàng trả",
  admin_adjust: "KeyHaus điều chỉnh",
};

/** 120 -> "+120", -50 -> "-50" */
export const formatPointsDelta = (delta: number): string =>
  `${delta > 0 ? "+" : ""}${countFormatter.format(delta)}`;

export const pointsToVnd = (points: number): number => points * POINT_VALUE_VND;

/**
 * Most points this order can take: at most 50% of `afterCoupon`, within the
 * balance, in steps of 10. 0 when that is below the minimum of 50.
 */
export function maxUsablePoints(balance: number, afterCoupon: number): number {
  const byAmount = Math.floor(afterCoupon / 2 / POINT_VALUE_VND);
  const most =
    Math.floor(Math.min(balance, byAmount) / POINTS_STEP) * POINTS_STEP;
  return most < MIN_POINTS_TO_USE ? 0 : most;
}

export type PointsUse = {
  points: number;
  /** Why fewer points than requested are used; null when all of them are. */
  problem: string | null;
};

/** Points really used for a request, never more than what was asked for. */
export function resolvePointsUse(
  requested: number,
  { balance, afterCoupon }: { balance: number; afterCoupon: number },
): PointsUse {
  if (!Number.isSafeInteger(requested) || requested < 0) {
    throw new RangeError(`Expected a number of points, got ${requested}`);
  }
  if (requested === 0) return { points: 0, problem: null };
  if (requested < MIN_POINTS_TO_USE) {
    return {
      points: 0,
      problem: `Dùng tối thiểu ${formatPoints(MIN_POINTS_TO_USE)}`,
    };
  }
  if (requested % POINTS_STEP !== 0) {
    return {
      points: 0,
      problem: `Số điểm dùng phải là bội số của ${POINTS_STEP}`,
    };
  }
  const most = maxUsablePoints(balance, afterCoupon);
  if (requested <= most) return { points: requested, problem: null };
  if (requested > balance) {
    return { points: most, problem: `Bạn chỉ có ${formatPoints(balance)}` };
  }
  return {
    points: most,
    problem:
      most === 0
        ? "Đơn này chưa đủ giá trị để dùng điểm"
        : `Đơn này dùng được tối đa ${formatPoints(most)} (${formatVnd(pointsToVnd(most))})`,
  };
}

/** Points earned by an order: goods only, shipping never counts. */
export function earnedPoints(
  afterCoupon: number,
  pointsDiscount: number,
): number {
  return Math.floor((afterCoupon - pointsDiscount) / VND_PER_EARNED_POINT);
}

export type PointsChange = {
  reason: "order_cancel_refund" | "order_cancel_revoke" | "return_revoke";
  delta: number;
  balanceAfter: number;
  /** Points that should have been taken back but were already spent. */
  shortfall: number;
};

/** Takes points back without ever going below zero (PLAN 6.4). */
function revoke(
  reason: "order_cancel_revoke" | "return_revoke",
  points: number,
  balance: number,
): PointsChange {
  const taken = Math.min(points, balance);
  return {
    reason,
    delta: 0 - taken,
    balanceAfter: balance - taken,
    shortfall: points - taken,
  };
}

/**
 * Ledger entries of a cancelled order: the points it used come back, and
 * points it had already earned (only as a safeguard) are taken away.
 */
export function pointsChangesOnCancel(input: {
  balance: number;
  pointsUsed: number;
  /** Points already credited for this order, normally 0. */
  pointsCredited: number;
}): PointsChange[] {
  const changes: PointsChange[] = [];
  let { balance } = input;
  if (input.pointsUsed > 0) {
    balance += input.pointsUsed;
    changes.push({
      reason: "order_cancel_refund",
      delta: input.pointsUsed,
      balanceAfter: balance,
      shortfall: 0,
    });
  }
  if (input.pointsCredited > 0) {
    changes.push(revoke("order_cancel_revoke", input.pointsCredited, balance));
  }
  return changes;
}

/**
 * Points taken back when goods are refunded, in proportion to the money.
 * Several partial refunds add up to exactly the points of the order.
 */
export function pointsChangeOnRefund(input: {
  balance: number;
  /** Points credited for the order. */
  pointsEarned: number;
  /** What the customer paid for the goods: after coupon and points. */
  paidForGoods: number;
  refundAmount: number;
  /** Refunds already made on the same order. */
  refundedBefore?: number;
}): PointsChange | null {
  const {
    pointsEarned,
    paidForGoods,
    refundAmount,
    refundedBefore = 0,
  } = input;
  if (pointsEarned <= 0 || paidForGoods <= 0 || refundAmount <= 0) return null;
  const owedAt = (refunded: number) =>
    Math.floor(
      (pointsEarned * Math.min(refunded, paidForGoods)) / paidForGoods,
    );
  const points = owedAt(refundedBefore + refundAmount) - owedAt(refundedBefore);
  return points > 0 ? revoke("return_revoke", points, input.balance) : null;
}
