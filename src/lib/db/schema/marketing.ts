import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

import { BANNER_PLACEMENTS, COUPON_TYPES } from "../../domain/enums";
import { dateTime, fk, id, money, timestamps } from "./columns";
import { variants } from "./catalog";
import { orders } from "./orders";
import { users } from "./users";

// PLAN 5.3: marketing.

export const banners = mysqlTable(
  "banners",
  {
    id: id(),
    title: varchar("title", { length: 160 }).notNull(),
    subtitle: varchar("subtitle", { length: 255 }).notNull().default(""),
    imageUrl: varchar("image_url", { length: 500 }).notNull(),
    linkUrl: varchar("link_url", { length: 500 }).notNull(),
    placement: mysqlEnum("placement", BANNER_PLACEMENTS).notNull(),
    sort: int("sort").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    startsAt: dateTime("starts_at"),
    endsAt: dateTime("ends_at"),
    ...timestamps(),
  },
  (t) => [index("banners_placement_sort_idx").on(t.placement, t.sort)],
);

/** Two active flash sales must not overlap in time: validated in the admin action. */
export const flashSales = mysqlTable(
  "flash_sales",
  {
    id: id(),
    name: varchar("name", { length: 160 }).notNull(),
    startsAt: dateTime("starts_at").notNull(),
    endsAt: dateTime("ends_at").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    index("flash_sales_active_window_idx").on(t.isActive, t.startsAt, t.endsAt),
    check("flash_sales_window_valid", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

export const flashSaleItems = mysqlTable(
  "flash_sale_items",
  {
    id: id(),
    flashSaleId: fk("flash_sale_id")
      .notNull()
      .references(() => flashSales.id, { onDelete: "cascade" }),
    variantId: fk("variant_id")
      .notNull()
      .references(() => variants.id),
    salePrice: money("sale_price").notNull(),
    quota: int("quota", { unsigned: true }).notNull(),
    sold: int("sold", { unsigned: true }).notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("flash_sale_items_sale_variant_unique").on(
      t.flashSaleId,
      t.variantId,
    ),
    index("flash_sale_items_variant_id_idx").on(t.variantId),
    check("flash_sale_items_sold_within_quota", sql`${t.sold} <= ${t.quota}`),
  ],
);

export const coupons = mysqlTable(
  "coupons",
  {
    id: id(),
    /** Always stored UPPERCASE. */
    code: varchar("code", { length: 40 }).notNull(),
    description: varchar("description", { length: 200 }).notNull().default(""),
    type: mysqlEnum("type", COUPON_TYPES).notNull(),
    /** Percent (1-90) for `percent`, VND for `fixed`, unused for `free_shipping`. */
    value: int("value", { unsigned: true }).notNull().default(0),
    /** Cap for `percent` coupons. */
    maxDiscount: money("max_discount"),
    minSubtotal: money("min_subtotal").notNull().default(0),
    startsAt: dateTime("starts_at").notNull(),
    endsAt: dateTime("ends_at").notNull(),
    usageLimit: int("usage_limit", { unsigned: true }),
    perUserLimit: int("per_user_limit", { unsigned: true })
      .notNull()
      .default(1),
    usedCount: int("used_count", { unsigned: true }).notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    /** Whether the coupon also discounts flash-sale lines. */
    appliesToFlashSale: boolean("applies_to_flash_sale")
      .notNull()
      .default(false),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("coupons_code_unique").on(t.code),
    check(
      "coupons_percent_value_range",
      sql`${t.type} <> 'percent' OR ${t.value} BETWEEN 1 AND 90`,
    ),
    check("coupons_window_valid", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

export const couponRedemptions = mysqlTable(
  "coupon_redemptions",
  {
    id: id(),
    couponId: fk("coupon_id")
      .notNull()
      .references(() => coupons.id),
    userId: fk("user_id")
      .notNull()
      .references(() => users.id),
    orderId: fk("order_id")
      .notNull()
      .references(() => orders.id),
    discountAmount: money("discount_amount").notNull(),
    /** Set when the order is cancelled (the use no longer counts). */
    revertedAt: dateTime("reverted_at"),
    ...timestamps(),
  },
  (t) => [
    index("coupon_redemptions_coupon_user_idx").on(t.couponId, t.userId),
    uniqueIndex("coupon_redemptions_order_unique").on(t.orderId),
  ],
);
