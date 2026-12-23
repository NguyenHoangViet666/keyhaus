import { DAY_MS, startOfDayVN, vnDayKey } from "./datetime";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "./enums";

/**
 * Revenue of the dashboard (PLAN Phase 8): orders that were delivered, plus
 * VNPay orders already paid. Cancelled orders never count, even when the
 * money still has to go back. An order counts on the day the money came in.
 */
export function countsAsRevenue(order: {
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
}): boolean {
  if (order.status === "cancelled") return false;
  if (order.status === "delivered" || order.status === "completed") return true;
  return order.paymentMethod === "vnpay" && order.paymentStatus === "paid";
}

export const REVENUE_DAYS = 30;

export type RevenueDay = {
  /** "2026-12-20", a day in Vietnam. */
  day: string;
  revenue: number;
  orders: number;
};

/** Midnight in Vietnam that begins the last `days` days, today included. */
export const revenueStart = (now: Date, days = REVENUE_DAYS): Date =>
  new Date(startOfDayVN(now).getTime() - (days - 1) * DAY_MS);

/** One entry per day, oldest first; days without an order are 0. */
export function fillRevenueDays(
  rows: ReadonlyArray<RevenueDay>,
  now: Date,
  days = REVENUE_DAYS,
): RevenueDay[] {
  const found = new Map(rows.map((row) => [row.day, row]));
  const start = revenueStart(now, days).getTime();
  return Array.from({ length: days }, (_, index) => {
    const day = vnDayKey(new Date(start + index * DAY_MS));
    return found.get(day) ?? { day, revenue: 0, orders: 0 };
  });
}

/** Total of the last `count` entries of a filled list. */
export function sumLastDays(
  days: ReadonlyArray<RevenueDay>,
  count: number,
): { revenue: number; orders: number } {
  return days.slice(-count).reduce(
    (sum, day) => ({
      revenue: sum.revenue + day.revenue,
      orders: sum.orders + day.orders,
    }),
    { revenue: 0, orders: 0 },
  );
}
