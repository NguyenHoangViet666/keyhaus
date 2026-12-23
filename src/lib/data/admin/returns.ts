import "server-only";

import { and, asc, desc, eq, inArray, like, or, sql } from "drizzle-orm";

import { refundedBefore } from "@/lib/admin/returns";
import { db } from "@/lib/db/client";
import {
  orderItems,
  orders,
  returnItems,
  returnRequests,
  users,
} from "@/lib/db/schema";
import {
  RETURN_STATUSES,
  type ReturnReason,
  type ReturnStatus,
} from "@/lib/domain/enums";
import { refundLimit, returnedValue } from "@/lib/domain/returns";
import {
  choiceParam,
  textParam,
  type RawParams,
} from "@/lib/validation/admin/lists";

import { containing, pageOf, type PageOf } from "./paging";

/** `open`: the shop still has something to do. */
export const OPEN_RETURN_STATUSES = [
  "requested",
  "approved",
  "received",
] as const satisfies ReadonlyArray<ReturnStatus>;

export type ReturnFilters = { q: string; status: ReturnStatus | "open" | null };

export const readReturnFilters = (params: RawParams): ReturnFilters => ({
  q: textParam(params.q),
  status: choiceParam(params.status, ["open", ...RETURN_STATUSES]),
});

export type AdminReturnRow = {
  code: string;
  orderCode: string;
  customer: string;
  reason: ReturnReason;
  status: ReturnStatus;
  units: number;
  refundAmount: number | null;
  createdAt: number;
};

export function listReturns(
  filters: ReturnFilters,
  page: number,
): Promise<PageOf<AdminReturnRow>> {
  const text = containing(filters.q);
  const where = and(
    filters.q === ""
      ? undefined
      : or(
          like(returnRequests.code, text),
          like(orders.code, text),
          like(users.fullName, text),
          like(users.email, text),
        ),
    filters.status === "open"
      ? inArray(returnRequests.status, [...OPEN_RETURN_STATUSES])
      : filters.status
        ? eq(returnRequests.status, filters.status)
        : undefined,
  );
  return pageOf(
    page,
    async () => {
      const [row] = await db
        .select({ total: sql`COUNT(*)`.mapWith(Number) })
        .from(returnRequests)
        .innerJoin(orders, eq(orders.id, returnRequests.orderId))
        .innerJoin(users, eq(users.id, returnRequests.userId))
        .where(where);
      return row?.total ?? 0;
    },
    async ({ limit, offset }) => {
      const rows = await db
        .select({
          code: returnRequests.code,
          orderCode: orders.code,
          customer: users.fullName,
          reason: returnRequests.reason,
          status: returnRequests.status,
          units: sql`(
            SELECT COALESCE(SUM(${returnItems.quantity}), 0) FROM ${returnItems}
            WHERE ${returnItems.returnRequestId} = ${returnRequests.id}
          )`.mapWith(Number),
          refundAmount: returnRequests.refundAmount,
          createdAt: returnRequests.createdAt,
        })
        .from(returnRequests)
        .innerJoin(orders, eq(orders.id, returnRequests.orderId))
        .innerJoin(users, eq(users.id, returnRequests.userId))
        .where(where)
        .orderBy(desc(returnRequests.createdAt), desc(returnRequests.id))
        .limit(limit)
        .offset(offset);
      return rows.map((row) => ({
        ...row,
        createdAt: row.createdAt.getTime(),
      }));
    },
  );
}

export type AdminReturnDTO = {
  code: string;
  status: ReturnStatus;
  reason: ReturnReason;
  note: string | null;
  adminNote: string | null;
  createdAt: number;
  resolvedAt: number | null;
  resolvedBy: string | null;
  refundAmount: number | null;
  order: { code: string; total: number; deliveredAt: number | null };
  customer: { email: string; fullName: string; phone: string };
  items: Array<{
    id: number;
    productName: string;
    variantName: string;
    sku: string;
    unitPrice: number;
    quantity: number;
  }>;
  refund: {
    /** Share of the goods in what was paid, never above the limit. */
    proposed: number;
    limit: number;
    before: number;
  };
};

export async function getAdminReturn(
  code: string,
): Promise<AdminReturnDTO | null> {
  const [row] = await db
    .select({
      request: returnRequests,
      order: orders,
      email: users.email,
      fullName: users.fullName,
    })
    .from(returnRequests)
    .innerJoin(orders, eq(orders.id, returnRequests.orderId))
    .innerJoin(users, eq(users.id, returnRequests.userId))
    .where(eq(returnRequests.code, code));
  if (!row) return null;
  const { request, order } = row;

  const [items, before, resolver] = await Promise.all([
    db
      .select({
        id: returnItems.id,
        productName: orderItems.productName,
        variantName: orderItems.variantName,
        sku: orderItems.sku,
        unitPrice: orderItems.unitPrice,
        quantity: returnItems.quantity,
      })
      .from(returnItems)
      .innerJoin(orderItems, eq(orderItems.id, returnItems.orderItemId))
      .where(eq(returnItems.returnRequestId, request.id))
      .orderBy(asc(returnItems.id)),
    refundedBefore(db, order.id, request.id),
    request.resolvedBy === null
      ? []
      : db
          .select({ fullName: users.fullName })
          .from(users)
          .where(eq(users.id, request.resolvedBy)),
  ]);
  const limit = refundLimit(order, before);
  const paidForGoods =
    order.subtotal - order.discountTotal - order.pointsDiscount;

  return {
    code: request.code,
    status: request.status,
    reason: request.reason,
    note: request.note,
    adminNote: request.adminNote,
    createdAt: request.createdAt.getTime(),
    resolvedAt: request.resolvedAt?.getTime() ?? null,
    resolvedBy: resolver[0]?.fullName ?? null,
    refundAmount: request.refundAmount,
    order: {
      code: order.code,
      total: order.total,
      deliveredAt: order.deliveredAt?.getTime() ?? null,
    },
    customer: {
      email: row.email,
      fullName: row.fullName,
      phone: order.shipPhone,
    },
    items,
    refund: {
      proposed: Math.min(
        limit,
        returnedValue({ subtotal: order.subtotal, paidForGoods }, items),
      ),
      limit,
      before,
    },
  };
}
