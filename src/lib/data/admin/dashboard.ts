import "server-only";

import { and, count, desc, eq, gte, lte, or, sql, sum } from "drizzle-orm";

import { db } from "@/lib/db/client";
import {
  orderItems,
  orders,
  products,
  returnRequests,
  users,
  variants,
} from "@/lib/db/schema";
import type { OrderStatus } from "@/lib/domain/enums";
import {
  fillRevenueDays,
  revenueStart,
  sumLastDays,
  type RevenueDay,
} from "@/lib/domain/revenue";
import { LOW_STOCK_THRESHOLD } from "@/lib/domain/stock";

import { hasRefundDue } from "./orders";

/** Numbers of the dashboard (PLAN Phase 8). Always read fresh. */

type Amount = { revenue: number; orders: number };

export type DashboardDTO = {
  revenue: { today: Amount; week: Amount; month: Amount; days: RevenueDay[] };
  waiting: {
    orders: number;
    returns: number;
    refunds: number;
    lowStock: number;
  };
  topProducts: Array<{
    id: number;
    name: string;
    slug: string;
    units: number;
    revenue: number;
  }>;
  latestOrders: Array<{
    code: string;
    customer: string;
    status: OrderStatus;
    total: number;
    placedAt: number;
  }>;
};

/** `countsAsRevenue` (src/lib/domain/revenue.ts) as SQL. */
const countsAsRevenueSql = or(
  sql`${orders.status} IN ('delivered', 'completed')`,
  and(
    eq(orders.paymentMethod, "vnpay"),
    eq(orders.paymentStatus, "paid"),
    sql`${orders.status} <> 'cancelled'`,
  ),
);

/** COD money comes in at delivery, `paid_at` says so for both methods. */
const earnedAt = sql<Date>`COALESCE(${orders.paidAt}, ${orders.deliveredAt})`;

export async function getDashboard(now: Date): Promise<DashboardDTO> {
  const from = revenueStart(now);
  const earnedLately = and(
    countsAsRevenueSql,
    // Compared as DATETIME: an expression has no column type to convert by.
    sql`${earnedAt} >= ${toSqlDate(from)}`,
    sql`${earnedAt} <= ${toSqlDate(now)}`,
  );
  // Vietnam is UTC+7 all year, see src/lib/domain/datetime.ts.
  const day = sql<string>`DATE_FORMAT(DATE_ADD(${earnedAt}, INTERVAL 7 HOUR), '%Y-%m-%d')`;
  const units = sum(orderItems.quantity).mapWith(Number);
  const revenue = sum(orderItems.lineTotal).mapWith(Number);

  const [dayRows, topProducts, latest, pending, requested, refunds, lowStock] =
    await Promise.all([
      db
        .select({
          day: day.as("day"),
          revenue: sum(orders.total).mapWith(Number),
          orders: count(),
        })
        .from(orders)
        .where(earnedLately)
        .groupBy(sql`day`),
      db
        .select({
          id: products.id,
          name: products.name,
          slug: products.slug,
          units,
          revenue,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .innerJoin(products, eq(products.id, orderItems.productId))
        .where(earnedLately)
        .groupBy(products.id, products.name, products.slug)
        .orderBy(desc(units), desc(revenue), products.id)
        .limit(10),
      db
        .select({
          code: orders.code,
          customer: users.fullName,
          status: orders.status,
          total: orders.total,
          placedAt: orders.placedAt,
        })
        .from(orders)
        .innerJoin(users, eq(users.id, orders.userId))
        .orderBy(desc(orders.placedAt), desc(orders.id))
        .limit(8),
      db.$count(orders, eq(orders.status, "pending")),
      // Approved returns wait for the parcel, received ones for the money.
      db.$count(
        returnRequests,
        sql`${returnRequests.status} IN ('requested', 'approved', 'received')`,
      ),
      db.$count(orders, hasRefundDue()),
      db
        .select({ value: count() })
        .from(variants)
        .innerJoin(products, eq(products.id, variants.productId))
        .where(
          and(
            eq(products.status, "active"),
            eq(variants.isActive, true),
            lte(variants.stock, LOW_STOCK_THRESHOLD),
            gte(variants.stock, 0),
          ),
        ),
    ]);

  const days = fillRevenueDays(dayRows, now);
  return {
    revenue: {
      today: sumLastDays(days, 1),
      week: sumLastDays(days, 7),
      month: sumLastDays(days, 30),
      days,
    },
    waiting: {
      orders: pending,
      returns: requested,
      refunds,
      lowStock: lowStock[0]?.value ?? 0,
    },
    topProducts,
    latestOrders: latest.map((order) => ({
      ...order,
      placedAt: order.placedAt.getTime(),
    })),
  };
}

const toSqlDate = (date: Date): string =>
  date.toISOString().slice(0, 23).replace("T", " ");
