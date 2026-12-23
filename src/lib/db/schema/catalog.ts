import { sql } from "drizzle-orm";
import {
  type AnyMySqlColumn,
  boolean,
  check,
  decimal,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

import { INVENTORY_REASONS, PRODUCT_STATUSES } from "../../domain/enums";
import {
  createdAt,
  dateTime,
  fk,
  id,
  money,
  timestamps,
} from "./columns";
import { users } from "./users";

// PLAN 5.2: catalog.

/** One row of the spec table shown on the product page. */
export type ProductSpec = { group: string; label: string; value: string };

/** Variant options, e.g. `{ "Switch": "Gateron Yellow", "Màu": "Trắng" }`. */
export type VariantOptions = Record<string, string>;

/** Two levels at most (parent -> child): enforced in code. */
export const categories = mysqlTable(
  "categories",
  {
    id: id(),
    parentId: fk("parent_id").references((): AnyMySqlColumn => categories.id),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 191 }).notNull(),
    description: varchar("description", { length: 500 }).notNull().default(""),
    sort: int("sort").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("categories_slug_unique").on(t.slug),
    index("categories_parent_sort_idx").on(t.parentId, t.sort),
  ],
);

export const brands = mysqlTable(
  "brands",
  {
    id: id(),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 191 }).notNull(),
    logoUrl: varchar("logo_url", { length: 500 }),
    description: varchar("description", { length: 500 }).notNull().default(""),
    ...timestamps(),
  },
  (t) => [uniqueIndex("brands_slug_unique").on(t.slug)],
);

/**
 * `FULLTEXT(search_text)` is created by the custom migration
 * `drizzle/0001_products_search_fulltext.sql`: drizzle-kit cannot declare it.
 */
export const products = mysqlTable(
  "products",
  {
    id: id(),
    slug: varchar("slug", { length: 191 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    brandId: fk("brand_id")
      .notNull()
      .references(() => brands.id),
    categoryId: fk("category_id")
      .notNull()
      .references(() => categories.id),
    shortDescription: varchar("short_description", { length: 300 })
      .notNull()
      .default(""),
    /** Markdown. Rendered with a small renderer + sanitizer, never raw HTML. */
    description: text("description").notNull(),
    specs: json("specs")
      .$type<ProductSpec[]>()
      .notNull()
      .default(sql`(json_array())`),
    status: mysqlEnum("status", PRODUCT_STATUSES).notNull().default("draft"),
    /** name + brand + categories + attribute values, accent-free and lowercase. */
    searchText: text("search_text").notNull(),
    /** Cached from active variants for fast sort/filter. */
    minPrice: money("min_price").notNull().default(0),
    maxPrice: money("max_price").notNull().default(0),
    ratingAvg: decimal("rating_avg", { precision: 2, scale: 1, mode: "number" })
      .notNull()
      .default(0),
    ratingCount: int("rating_count", { unsigned: true }).notNull().default(0),
    /** Incremented when an order reaches `delivered`. */
    soldCount: int("sold_count", { unsigned: true }).notNull().default(0),
    publishedAt: dateTime("published_at"),
    /** Page title and description for search engines; null = name and summary. */
    seoTitle: varchar("seo_title", { length: 120 }),
    seoDescription: varchar("seo_description", { length: 300 }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("products_slug_unique").on(t.slug),
    index("products_status_category_idx").on(t.status, t.categoryId),
    index("products_status_min_price_idx").on(t.status, t.minPrice),
    index("products_status_sold_count_idx").on(t.status, t.soldCount),
    index("products_status_published_at_idx").on(t.status, t.publishedAt),
    index("products_brand_id_idx").on(t.brandId),
  ],
);

/** Product-level filter attributes, e.g. `layout = 75%`. */
export const productAttributes = mysqlTable(
  "product_attributes",
  {
    id: id(),
    productId: fk("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    attrKey: varchar("attr_key", { length: 40 }).notNull(),
    attrValue: varchar("attr_value", { length: 80 }).notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("product_attributes_product_key_value_unique").on(
      t.productId,
      t.attrKey,
      t.attrValue,
    ),
    index("product_attributes_key_value_idx").on(t.attrKey, t.attrValue),
  ],
);

export const productImages = mysqlTable(
  "product_images",
  {
    id: id(),
    productId: fk("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    url: varchar("url", { length: 500 }).notNull(),
    alt: varchar("alt", { length: 200 }).notNull().default(""),
    width: int("width", { unsigned: true }).notNull(),
    height: int("height", { unsigned: true }).notNull(),
    sort: int("sort").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("product_images_product_sort_idx").on(t.productId, t.sort)],
);

export const variants = mysqlTable(
  "variants",
  {
    id: id(),
    productId: fk("product_id")
      .notNull()
      .references(() => products.id),
    sku: varchar("sku", { length: 64 }).notNull(),
    /** e.g. "Gateron Yellow / Trắng". */
    name: varchar("name", { length: 120 }).notNull(),
    options: json("options").$type<VariantOptions>().notNull(),
    price: money("price").notNull(),
    /** Strike-through price, must be greater than `price` when set. */
    compareAtPrice: money("compare_at_price"),
    /** Every change goes through `inventory_movements` in the same transaction. */
    stock: int("stock", { unsigned: true }).notNull().default(0),
    weightG: int("weight_g", { unsigned: true }).notNull(),
    imageId: fk("image_id").references((): AnyMySqlColumn => productImages.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").notNull().default(true),
    sort: int("sort").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("variants_sku_unique").on(t.sku),
    index("variants_product_sort_idx").on(t.productId, t.sort),
    check("variants_stock_non_negative", sql`${t.stock} >= 0`),
    check(
      "variants_compare_at_above_price",
      sql`${t.compareAtPrice} IS NULL OR ${t.compareAtPrice} > ${t.price}`,
    ),
  ],
);

/** Append-only stock ledger: one row for every change of `variants.stock`. */
export const inventoryMovements = mysqlTable(
  "inventory_movements",
  {
    id: id(),
    variantId: fk("variant_id")
      .notNull()
      .references(() => variants.id),
    delta: int("delta").notNull(),
    reason: mysqlEnum("reason", INVENTORY_REASONS).notNull(),
    refType: varchar("ref_type", { length: 20 }),
    refId: fk("ref_id"),
    note: varchar("note", { length: 255 }),
    /** null = system or customer. */
    actorId: fk("actor_id").references(() => users.id),
    stockAfter: int("stock_after", { unsigned: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("inventory_movements_variant_created_idx").on(
      t.variantId,
      t.createdAt,
    ),
    index("inventory_movements_ref_idx").on(t.refType, t.refId),
  ],
);

/**
 * "Notify me when back in stock". At most one pending row per
 * (variant, email): checked in code, MySQL has no partial unique index.
 */
export const stockSubscriptions = mysqlTable(
  "stock_subscriptions",
  {
    id: id(),
    variantId: fk("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 191 }).notNull(),
    userId: fk("user_id").references(() => users.id, { onDelete: "set null" }),
    notifiedAt: dateTime("notified_at"),
    ...timestamps(),
  },
  (t) => [
    index("stock_subscriptions_variant_email_idx").on(t.variantId, t.email),
    index("stock_subscriptions_email_idx").on(t.email),
  ],
);
