import "server-only";

import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  like,
  lt,
  or,
  sql,
  sum,
  type SQL,
} from "drizzle-orm";

import { db } from "@/lib/db/client";
import {
  orderEvents,
  orderItems,
  orders,
  payments,
  products,
  returnRequests,
  users,
} from "@/lib/db/schema";
import {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type OrderStatus,
  type PaymentMethod,
  type PaymentProvider,
  type PaymentStatus,
  type PaymentTxnStatus,
  type ReturnStatus,
} from "@/lib/domain/enums";
import { refundsDue } from "@/lib/domain/payments";
import { publishAfterResponse } from "@/lib/orders/publish";
import { settleDueOrders, type DueScope } from "@/lib/orders/settlement";
import {
  choiceParam,
  dayParam,
  dayRange,
  textParam,
  type RawParams,
} from "@/lib/validation/admin/lists";

import { containing, pageOf, type PageOf } from "./paging";

/** Orders as the shop sees them (PLAN 8.4). */

/** Orders one view of a list or the dashboard settles, a page full. */
export const DUE_PER_VIEW = 20;

/**
 * Deadlines first, as on the customer's side: staff should not look at an
 * order that ran out of time and wonder why it holds stock (PLAN 6.11).
 * Pages and the export call this right after the role check. Housekeeping
 * must not take the page down, so an error is only logged.
 */
export async function settleBeforeStaffRead(
  scope: Pick<DueScope, "code"> | Pick<DueScope, "newest">,
  now: Date,
): Promise<void> {
  try {
    const { effects } = await settleDueOrders(now, scope);
    publishAfterResponse(effects);
  } catch (error) {
    const reason = error instanceof Error ? error.name : "unknown error";
    console.error(`[orders] could not look for overdue orders: ${reason}`);
  }
}

const receivedPayments = sql`(
  SELECT COUNT(*) FROM ${payments}
  WHERE ${payments.orderId} = ${orders.id} AND ${payments.status} = 'success'
)`;
const openPayments = sql`(
  SELECT COUNT(*) FROM ${payments}
  WHERE ${payments.orderId} = ${orders.id} AND ${payments.status} = 'success'
    AND ${payments.refundedAt} IS NULL
)`;

/**
 * `refundsDue` (src/lib/domain/payments.ts) as SQL: an order holds money it
 * should not have. For a live order the first payment is the right one, so
 * one open payment is expected.
 */
export const hasRefundDue = (): SQL =>
  sql`(${openPayments} > IF(${orders.status} = 'cancelled', 0, LEAST(1, ${receivedPayments})))`;

export type OrderFilters = {
  q: string;
  status: OrderStatus | null;
  method: PaymentMethod | null;
  payment: PaymentStatus | "refund_due" | null;
  from: string | null;
  to: string | null;
};

export const readOrderFilters = (params: RawParams): OrderFilters => ({
  q: textParam(params.q),
  status: choiceParam(params.status, ORDER_STATUSES),
  method: choiceParam(params.method, PAYMENT_METHODS),
  payment: choiceParam(params.payment, [...PAYMENT_STATUSES, "refund_due"]),
  from: dayParam(params.from),
  to: dayParam(params.to),
});

/** Shared by the list and the CSV export, so both show the same orders. */
export function orderFilterSql(filters: OrderFilters): SQL | undefined {
  const { start, end } = dayRange(filters.from, filters.to);
  const text = containing(filters.q);
  return and(
    filters.q === ""
      ? undefined
      : or(
          like(orders.code, text),
          like(orders.shipName, text),
          like(orders.shipPhone, text),
          like(orders.trackingCode, text),
          inArray(
            orders.userId,
            db
              .select({ id: users.id })
              .from(users)
              .where(or(like(users.email, text), like(users.fullName, text))),
          ),
        ),
    filters.status ? eq(orders.status, filters.status) : undefined,
    filters.method ? eq(orders.paymentMethod, filters.method) : undefined,
    filters.payment === "refund_due"
      ? hasRefundDue()
      : filters.payment
        ? eq(orders.paymentStatus, filters.payment)
        : undefined,
    start ? gte(orders.placedAt, start) : undefined,
    end ? lt(orders.placedAt, end) : undefined,
  );
}

export type AdminOrderRow = {
  code: string;
  customer: string;
  phone: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  refundDue: boolean;
  units: number;
  total: number;
  placedAt: number;
};

export function listOrders(
  filters: OrderFilters,
  page: number,
): Promise<PageOf<AdminOrderRow>> {
  const where = orderFilterSql(filters);
  return pageOf(
    page,
    () => db.$count(orders, where),
    async ({ limit, offset }) => {
      const rows = await db
        .select({
          id: orders.id,
          code: orders.code,
          customer: orders.shipName,
          phone: orders.shipPhone,
          status: orders.status,
          paymentMethod: orders.paymentMethod,
          paymentStatus: orders.paymentStatus,
          refundDue: sql`${hasRefundDue()}`.mapWith(Boolean),
          total: orders.total,
          placedAt: orders.placedAt,
        })
        .from(orders)
        .where(where)
        .orderBy(desc(orders.placedAt), desc(orders.id))
        .limit(limit)
        .offset(offset);
      // A query of its own: in a select from one table Drizzle leaves out the
      // table names, and a subquery would compare the wrong `id`.
      const units = await db
        .select({
          orderId: orderItems.orderId,
          total: sum(orderItems.quantity).mapWith(Number),
        })
        .from(orderItems)
        .where(
          inArray(
            orderItems.orderId,
            rows.map((row) => row.id),
          ),
        )
        .groupBy(orderItems.orderId);
      const unitsOf = new Map(units.map((row) => [row.orderId, row.total]));
      return rows.map(({ id, ...row }) => ({
        ...row,
        units: unitsOf.get(id) ?? 0,
        placedAt: row.placedAt.getTime(),
      }));
    },
  );
}

export type AdminPayment = {
  id: number;
  provider: PaymentProvider;
  txnRef: string;
  amount: number;
  status: PaymentTxnStatus;
  createdAt: number;
  /** Last change: for a successful payment, when the money came in. */
  settledAt: number;
  refundedAt: number | null;
  refundedBy: string | null;
  /** The shop still has to send this one back. */
  refundDue: boolean;
};

export type AdminOrderEvent = {
  id: number;
  from: OrderStatus | null;
  to: OrderStatus;
  note: string | null;
  actor: string | null;
  at: number;
};

export type AdminOrderDTO = {
  id: number;
  code: string;
  status: OrderStatus;
  customer: { id: number; email: string; fullName: string };
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotal: number;
  discountTotal: number;
  couponCode: string | null;
  pointsUsed: number;
  pointsDiscount: number;
  pointsEarned: number;
  shippingFee: number;
  total: number;
  ship: {
    name: string;
    phone: string;
    street: string;
    ward: string;
    provinceName: string;
  };
  note: string | null;
  trackingCode: string | null;
  carrier: string | null;
  cancelledReason: string | null;
  placedAt: number;
  items: Array<{
    id: number;
    productId: number;
    productName: string;
    variantName: string;
    sku: string;
    slug: string;
    unitPrice: number;
    originalPrice: number;
    flashSale: boolean;
    quantity: number;
    lineTotal: number;
  }>;
  events: AdminOrderEvent[];
  payments: AdminPayment[];
  returns: Array<{ code: string; status: ReturnStatus; createdAt: number }>;
};

export async function getAdminOrder(
  code: string,
): Promise<AdminOrderDTO | null> {
  const [row] = await db
    .select({ order: orders, email: users.email, fullName: users.fullName })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.userId))
    .where(eq(orders.code, code));
  if (!row) return null;
  const { order } = row;

  const [items, events, paymentRows, returns] = await Promise.all([
    db
      .select({
        id: orderItems.id,
        productId: orderItems.productId,
        productName: orderItems.productName,
        variantName: orderItems.variantName,
        sku: orderItems.sku,
        slug: products.slug,
        unitPrice: orderItems.unitPrice,
        originalPrice: orderItems.originalPrice,
        flashSaleItemId: orderItems.flashSaleItemId,
        quantity: orderItems.quantity,
        lineTotal: orderItems.lineTotal,
      })
      .from(orderItems)
      .innerJoin(products, eq(products.id, orderItems.productId))
      .where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.id)),
    db
      .select({
        id: orderEvents.id,
        from: orderEvents.fromStatus,
        to: orderEvents.toStatus,
        note: orderEvents.note,
        actor: users.fullName,
        createdAt: orderEvents.createdAt,
      })
      .from(orderEvents)
      .leftJoin(users, eq(users.id, orderEvents.actorId))
      .where(eq(orderEvents.orderId, order.id))
      .orderBy(asc(orderEvents.createdAt), asc(orderEvents.id)),
    db
      .select({
        id: payments.id,
        provider: payments.provider,
        txnRef: payments.txnRef,
        amount: payments.amount,
        status: payments.status,
        createdAt: payments.createdAt,
        updatedAt: payments.updatedAt,
        refundedAt: payments.refundedAt,
        refundedBy: users.fullName,
      })
      .from(payments)
      .leftJoin(users, eq(users.id, payments.refundedBy))
      .where(eq(payments.orderId, order.id))
      .orderBy(asc(payments.id)),
    db
      .select({
        code: returnRequests.code,
        status: returnRequests.status,
        createdAt: returnRequests.createdAt,
      })
      .from(returnRequests)
      .where(eq(returnRequests.orderId, order.id))
      .orderBy(desc(returnRequests.id)),
  ]);

  const attempts = paymentRows.map(({ createdAt, updatedAt, ...payment }) => ({
    ...payment,
    createdAt: createdAt.getTime(),
    settledAt: updatedAt.getTime(),
    refundedAt: payment.refundedAt?.getTime() ?? null,
  }));
  const due = new Set(refundsDue(order, attempts).map(({ id }) => id));

  return {
    id: order.id,
    code: order.code,
    status: order.status,
    customer: { id: order.userId, email: row.email, fullName: row.fullName },
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    subtotal: order.subtotal,
    discountTotal: order.discountTotal,
    couponCode: order.couponCode,
    pointsUsed: order.pointsUsed,
    pointsDiscount: order.pointsDiscount,
    pointsEarned: order.pointsEarned,
    shippingFee: order.shippingFee,
    total: order.total,
    ship: {
      name: order.shipName,
      phone: order.shipPhone,
      street: order.shipStreet,
      ward: order.shipWard,
      provinceName: order.shipProvinceName,
    },
    note: order.note,
    trackingCode: order.trackingCode,
    carrier: order.carrier,
    cancelledReason: order.cancelledReason,
    placedAt: order.placedAt.getTime(),
    items: items.map(({ flashSaleItemId, ...item }) => ({
      ...item,
      flashSale: flashSaleItemId !== null,
    })),
    events: events.map(({ createdAt, ...event }) => ({
      ...event,
      at: createdAt.getTime(),
    })),
    payments: attempts.map((payment) => ({
      ...payment,
      refundDue: due.has(payment.id),
    })),
    returns: returns.map((entry) => ({
      ...entry,
      createdAt: entry.createdAt.getTime(),
    })),
  };
}
