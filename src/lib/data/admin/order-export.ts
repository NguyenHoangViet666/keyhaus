import "server-only";

import { and, asc, desc, eq, inArray, lt, or, type SQL } from "drizzle-orm";

import { db } from "@/lib/db/client";
import { orderItems, orders, users } from "@/lib/db/schema";
import { CSV_BOM, csvLine } from "@/lib/domain/csv";
import { toVnInput } from "@/lib/domain/datetime";
import { ORDER_STATUS_LABELS } from "@/lib/domain/order-status";
import { paymentStatusLabel } from "@/lib/domain/payments";

import { orderFilterSql, type OrderFilters } from "./orders";

/**
 * Orders as CSV (PLAN Phase 8): the filter and the order of the admin list,
 * one line per order.
 */

type Cell = string | number | null;
type Order = typeof orders.$inferSelect;
type Exported = {
  order: Order;
  email: string;
  items: Array<{ sku: string; quantity: number }>;
};

const PAYMENT_METHODS = { cod: "COD", vnpay: "VNPay" };

/** "2026-12-23 14:05": sorts as text, and spreadsheets know it as a date. */
const time = (date: Date | null): string | null =>
  date && toVnInput(date).replace("T", " ");

const COLUMNS: ReadonlyArray<[title: string, cell: (row: Exported) => Cell]> = [
  ["Mã đơn", ({ order }) => order.code],
  ["Đặt lúc (giờ VN)", ({ order }) => time(order.placedAt)],
  ["Trạng thái", ({ order }) => ORDER_STATUS_LABELS[order.status]],
  ["Email khách", ({ email }) => email],
  ["Người nhận", ({ order }) => order.shipName],
  ["Số điện thoại", ({ order }) => order.shipPhone],
  ["Địa chỉ", ({ order }) => order.shipStreet],
  ["Phường, xã", ({ order }) => order.shipWard],
  ["Tỉnh, thành", ({ order }) => order.shipProvinceName],
  [
    "Hàng",
    ({ items }) =>
      items.map(({ sku, quantity }) => `${sku} x${quantity}`).join("; "),
  ],
  [
    "Số món",
    ({ items }) => items.reduce((sum, { quantity }) => sum + quantity, 0),
  ],
  ["Tạm tính", ({ order }) => order.subtotal],
  ["Mã giảm giá", ({ order }) => order.couponCode],
  ["Giảm giá", ({ order }) => order.discountTotal],
  ["Giảm bằng điểm", ({ order }) => order.pointsDiscount],
  ["Phí giao hàng", ({ order }) => order.shippingFee],
  ["Tổng", ({ order }) => order.total],
  ["Cách thanh toán", ({ order }) => PAYMENT_METHODS[order.paymentMethod]],
  ["Thanh toán", ({ order }) => paymentStatusLabel(order)],
  ["Thanh toán lúc (giờ VN)", ({ order }) => time(order.paidAt)],
  ["Đơn vị vận chuyển", ({ order }) => order.carrier],
  ["Mã vận đơn", ({ order }) => order.trackingCode],
  ["Giao xong lúc (giờ VN)", ({ order }) => time(order.deliveredAt)],
  ["Hủy lúc (giờ VN)", ({ order }) => time(order.cancelledAt)],
  ["Lý do hủy", ({ order }) => order.cancelledReason],
  ["Ghi chú của khách", ({ order }) => order.note],
];

export const EXPORT_BATCH = 500;

/** Pieces of the file, newest order first; never more than one batch in memory. */
export async function* exportOrders(
  filters: OrderFilters,
  batchSize = EXPORT_BATCH,
): AsyncGenerator<string, void, void> {
  yield CSV_BOM + csvLine(COLUMNS.map(([title]) => title));
  const where = orderFilterSql(filters);
  let last: Pick<Order, "placedAt" | "id"> | null = null;
  for (;;) {
    const batch = await loadBatch(where, last, batchSize);
    if (batch.length > 0) {
      yield batch
        .map((row) => csvLine(COLUMNS.map(([, cell]) => cell(row))))
        .join("");
    }
    if (batch.length < batchSize) return;
    last = batch.at(-1)?.order ?? null;
  }
}

/** Continues after the last order instead of counting an offset: orders that
 * arrive while the file is written shift nothing. */
async function loadBatch(
  where: SQL | undefined,
  last: Pick<Order, "placedAt" | "id"> | null,
  limit: number,
): Promise<Exported[]> {
  const rows = await db
    .select({ order: orders, email: users.email })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.userId))
    .where(
      and(
        where,
        last
          ? or(
              lt(orders.placedAt, last.placedAt),
              and(eq(orders.placedAt, last.placedAt), lt(orders.id, last.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(orders.placedAt), desc(orders.id))
    .limit(limit);
  if (rows.length === 0) return [];
  const items = await db
    .select({
      orderId: orderItems.orderId,
      sku: orderItems.sku,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(
      inArray(
        orderItems.orderId,
        rows.map(({ order }) => order.id),
      ),
    )
    .orderBy(asc(orderItems.id));
  const byOrder = Map.groupBy(items, (item) => item.orderId);
  return rows.map((row) => ({
    ...row,
    items: byOrder.get(row.order.id) ?? [],
  }));
}
