import { sql } from "drizzle-orm";
import {
  check,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  tinyint,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

import {
  POINT_REASONS,
  QUESTION_STATUSES,
  RETURN_REASONS,
  RETURN_STATUSES,
  REVIEW_STATUSES,
} from "../../domain/enums";
import {
  createdAt,
  dateTime,
  fk,
  id,
  money,
  timestamps,
} from "./columns";
import { products } from "./catalog";
import { orderItems, orders } from "./orders";
import { users } from "./users";

// PLAN 5.6: after-sales.

/** One review per (product, user), only after a delivered/completed order. */
export const reviews = mysqlTable(
  "reviews",
  {
    id: id(),
    productId: fk("product_id")
      .notNull()
      .references(() => products.id),
    userId: fk("user_id")
      .notNull()
      .references(() => users.id),
    orderId: fk("order_id")
      .notNull()
      .references(() => orders.id),
    rating: tinyint("rating", { unsigned: true }).notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    body: text("body").notNull(),
    status: mysqlEnum("status", REVIEW_STATUSES).notNull().default("published"),
    adminReply: text("admin_reply"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("reviews_product_user_unique").on(t.productId, t.userId),
    index("reviews_product_status_created_idx").on(
      t.productId,
      t.status,
      t.createdAt,
    ),
    index("reviews_user_id_idx").on(t.userId),
    check("reviews_rating_range", sql`${t.rating} BETWEEN 1 AND 5`),
  ],
);

/** Questions are public only once answered. */
export const productQuestions = mysqlTable(
  "product_questions",
  {
    id: id(),
    productId: fk("product_id")
      .notNull()
      .references(() => products.id),
    userId: fk("user_id")
      .notNull()
      .references(() => users.id),
    question: varchar("question", { length: 500 }).notNull(),
    answer: text("answer"),
    answeredBy: fk("answered_by").references(() => users.id),
    answeredAt: dateTime("answered_at"),
    status: mysqlEnum("status", QUESTION_STATUSES).notNull().default("pending"),
    ...timestamps(),
  },
  (t) => [
    index("product_questions_product_status_idx").on(t.productId, t.status),
    index("product_questions_user_created_idx").on(t.userId, t.createdAt),
  ],
);

export const returnRequests = mysqlTable(
  "return_requests",
  {
    id: id(),
    orderId: fk("order_id")
      .notNull()
      .references(() => orders.id),
    userId: fk("user_id")
      .notNull()
      .references(() => users.id),
    /** Public code, e.g. `RT261219-7XQ4M`. */
    code: varchar("code", { length: 20 }).notNull(),
    reason: mysqlEnum("reason", RETURN_REASONS).notNull(),
    note: text("note"),
    status: mysqlEnum("status", RETURN_STATUSES).notNull().default("requested"),
    refundAmount: money("refund_amount"),
    adminNote: text("admin_note"),
    resolvedBy: fk("resolved_by").references(() => users.id),
    resolvedAt: dateTime("resolved_at"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("return_requests_code_unique").on(t.code),
    index("return_requests_order_id_idx").on(t.orderId),
    index("return_requests_user_id_idx").on(t.userId),
    index("return_requests_status_created_idx").on(t.status, t.createdAt),
  ],
);

export const returnItems = mysqlTable(
  "return_items",
  {
    id: id(),
    returnRequestId: fk("return_request_id")
      .notNull()
      .references(() => returnRequests.id, { onDelete: "cascade" }),
    orderItemId: fk("order_item_id")
      .notNull()
      .references(() => orderItems.id),
    quantity: int("quantity", { unsigned: true }).notNull(),
    ...timestamps(),
  },
  (t) => [
    index("return_items_return_request_id_idx").on(t.returnRequestId),
    index("return_items_order_item_id_idx").on(t.orderItemId),
    check("return_items_quantity_positive", sql`${t.quantity} >= 1`),
  ],
);

/** Append-only points ledger; `users.points_balance` caches the running total. */
export const pointLedger = mysqlTable(
  "point_ledger",
  {
    id: id(),
    userId: fk("user_id")
      .notNull()
      .references(() => users.id),
    delta: int("delta").notNull(),
    reason: mysqlEnum("reason", POINT_REASONS).notNull(),
    orderId: fk("order_id").references(() => orders.id),
    note: varchar("note", { length: 255 }),
    balanceAfter: int("balance_after", { unsigned: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("point_ledger_user_created_idx").on(t.userId, t.createdAt),
    index("point_ledger_order_id_idx").on(t.orderId),
  ],
);
