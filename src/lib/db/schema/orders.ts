import { sql } from "drizzle-orm";
import {
  char,
  check,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

import {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_PROVIDERS,
  PAYMENT_STATUSES,
  PAYMENT_TXN_STATUSES,
} from "../../domain/enums";
import { createdAt, dateTime, fk, id, money, timestamps } from "./columns";
import { products, variants } from "./catalog";
import { flashSaleItems } from "./marketing";
import { users } from "./users";

// PLAN 5.5: orders.

export const orders = mysqlTable(
  "orders",
  {
    id: id(),
    /** Public code, e.g. `KH261219-7XQ4M`. Auto-increment ids never reach URLs. */
    code: varchar("code", { length: 20 }).notNull(),
    userId: fk("user_id")
      .notNull()
      .references(() => users.id),
    status: mysqlEnum("status", ORDER_STATUSES).notNull(),
    paymentMethod: mysqlEnum("payment_method", PAYMENT_METHODS).notNull(),
    paymentStatus: mysqlEnum("payment_status", PAYMENT_STATUSES)
      .notNull()
      .default("unpaid"),
    paidAt: dateTime("paid_at"),
    /** VNPay only: placed_at + 15 minutes. */
    paymentExpiresAt: dateTime("payment_expires_at"),
    /** Sum of line totals (flash-sale prices already applied). */
    subtotal: money("subtotal").notNull(),
    /** Coupon discount. */
    discountTotal: money("discount_total").notNull().default(0),
    pointsUsed: int("points_used", { unsigned: true }).notNull().default(0),
    pointsDiscount: money("points_discount").notNull().default(0),
    shippingFee: money("shipping_fee").notNull(),
    total: money("total").notNull(),
    /** Credited to the wallet only when the order reaches `delivered`. */
    pointsEarned: int("points_earned", { unsigned: true }).notNull().default(0),
    couponCode: varchar("coupon_code", { length: 40 }),
    // Shipping address snapshot taken when the order is placed.
    shipName: varchar("ship_name", { length: 120 }).notNull(),
    shipPhone: varchar("ship_phone", { length: 20 }).notNull(),
    shipProvinceCode: char("ship_province_code", { length: 4 }).notNull(),
    shipProvinceName: varchar("ship_province_name", { length: 80 }).notNull(),
    shipWard: varchar("ship_ward", { length: 120 }).notNull(),
    shipStreet: varchar("ship_street", { length: 255 }).notNull(),
    note: varchar("note", { length: 500 }),
    /**
     * Sent by the checkout form: the same form sent twice finds the first
     * order instead of placing another one (PLAN 9, Phase 6). null on orders
     * that did not come from the checkout.
     */
    idempotencyKey: varchar("idempotency_key", { length: 64 }),
    /** Required when moving to `shipping`. */
    trackingCode: varchar("tracking_code", { length: 40 }),
    carrier: varchar("carrier", { length: 40 }),
    cancelledReason: varchar("cancelled_reason", { length: 255 }),
    placedAt: dateTime("placed_at").notNull(),
    confirmedAt: dateTime("confirmed_at"),
    shippedAt: dateTime("shipped_at"),
    deliveredAt: dateTime("delivered_at"),
    cancelledAt: dateTime("cancelled_at"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("orders_code_unique").on(t.code),
    uniqueIndex("orders_user_idempotency_unique").on(
      t.userId,
      t.idempotencyKey,
    ),
    index("orders_user_placed_idx").on(t.userId, t.placedAt),
    index("orders_status_placed_idx").on(t.status, t.placedAt),
  ],
);

export const orderItems = mysqlTable(
  "order_items",
  {
    id: id(),
    orderId: fk("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: fk("variant_id")
      .notNull()
      .references(() => variants.id),
    productId: fk("product_id")
      .notNull()
      .references(() => products.id),
    // Snapshot of the product as it was sold.
    productName: varchar("product_name", { length: 200 }).notNull(),
    variantName: varchar("variant_name", { length: 120 }).notNull(),
    sku: varchar("sku", { length: 64 }).notNull(),
    imageUrl: varchar("image_url", { length: 500 }),
    /** Price actually paid per unit. */
    unitPrice: money("unit_price").notNull(),
    /** Regular variant price at the time of the order. */
    originalPrice: money("original_price").notNull(),
    flashSaleItemId: fk("flash_sale_item_id").references(
      () => flashSaleItems.id,
    ),
    quantity: int("quantity", { unsigned: true }).notNull(),
    lineTotal: money("line_total").notNull(),
    ...timestamps(),
  },
  (t) => [
    index("order_items_order_id_idx").on(t.orderId),
    index("order_items_variant_id_idx").on(t.variantId),
    index("order_items_product_id_idx").on(t.productId),
    check("order_items_quantity_positive", sql`${t.quantity} >= 1`),
    check(
      "order_items_line_total_matches",
      sql`${t.lineTotal} = ${t.unitPrice} * ${t.quantity}`,
    ),
  ],
);

/** Append-only status timeline. */
export const orderEvents = mysqlTable(
  "order_events",
  {
    id: id(),
    orderId: fk("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    fromStatus: mysqlEnum("from_status", ORDER_STATUSES),
    toStatus: mysqlEnum("to_status", ORDER_STATUSES).notNull(),
    note: varchar("note", { length: 500 }),
    /** null = system or the customer. */
    actorId: fk("actor_id").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("order_events_order_created_idx").on(t.orderId, t.createdAt)],
);

export const payments = mysqlTable(
  "payments",
  {
    id: id(),
    orderId: fk("order_id")
      .notNull()
      .references(() => orders.id),
    provider: mysqlEnum("provider", PAYMENT_PROVIDERS).notNull(),
    txnRef: varchar("txn_ref", { length: 64 }).notNull(),
    amount: money("amount").notNull(),
    status: mysqlEnum("status", PAYMENT_TXN_STATUSES)
      .notNull()
      .default("pending"),
    /** Provider payload (trimmed: never store full card/bank details). */
    raw: json("raw").$type<Record<string, unknown>>(),
    /**
     * When the shop sent a received amount back outside of a return: the order
     * was already cancelled, or paid twice. Marked by hand in the admin.
     */
    refundedAt: dateTime("refunded_at"),
    refundedBy: fk("refunded_by").references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("payments_txn_ref_unique").on(t.txnRef),
    index("payments_order_id_idx").on(t.orderId),
  ],
);
