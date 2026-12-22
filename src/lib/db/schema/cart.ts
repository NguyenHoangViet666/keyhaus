import { sql } from "drizzle-orm";
import {
  check,
  index,
  int,
  mysqlTable,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

import { fk, id, money, timestamps } from "./columns";
import { products, variants } from "./catalog";
import { users } from "./users";

// PLAN 5.4: carts and wishlist.

/**
 * Either a user cart or a guest cart (cookie `kh_cart`), never both.
 * `guest_token` holds the SHA-256 of the cookie, like `sessions.id`.
 * `user_id` has no ON DELETE action because MySQL forbids CHECK constraints on
 * columns with a referential action; users are locked, never deleted.
 */
export const carts = mysqlTable(
  "carts",
  {
    id: id(),
    userId: fk("user_id").references(() => users.id),
    guestToken: varchar("guest_token", { length: 64 }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("carts_user_id_unique").on(t.userId),
    uniqueIndex("carts_guest_token_unique").on(t.guestToken),
    check(
      "carts_exactly_one_owner",
      sql`(${t.userId} IS NULL) <> (${t.guestToken} IS NULL)`,
    ),
  ],
);

export const cartItems = mysqlTable(
  "cart_items",
  {
    id: id(),
    cartId: fk("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: fk("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    quantity: int("quantity", { unsigned: true }).notNull(),
    /**
     * Unit price the customer last agreed to see, so the cart can say "Giá đã
     * thay đổi từ X thành Y" (PLAN 6.10). Never used to compute an amount.
     */
    priceSeen: money("price_seen"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("cart_items_cart_variant_unique").on(t.cartId, t.variantId),
    index("cart_items_variant_id_idx").on(t.variantId),
    check("cart_items_quantity_range", sql`${t.quantity} BETWEEN 1 AND 10`),
  ],
);

export const wishlistItems = mysqlTable(
  "wishlist_items",
  {
    id: id(),
    userId: fk("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: fk("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("wishlist_items_user_product_unique").on(
      t.userId,
      t.productId,
    ),
    index("wishlist_items_product_id_idx").on(t.productId),
  ],
);
