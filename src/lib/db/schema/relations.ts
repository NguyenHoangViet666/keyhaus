import { relations } from "drizzle-orm";

import {
  pointLedger,
  productQuestions,
  returnItems,
  returnRequests,
  reviews,
} from "./after-sales";
import { cartItems, carts, wishlistItems } from "./cart";
import {
  brands,
  categories,
  inventoryMovements,
  productAttributes,
  productImages,
  products,
  stockSubscriptions,
  variants,
} from "./catalog";
import {
  couponRedemptions,
  coupons,
  flashSaleItems,
  flashSales,
} from "./marketing";
import { orderEvents, orderItems, orders, payments } from "./orders";
import { auditLogs } from "./system";
import { addresses, passwordResetTokens, sessions, users } from "./users";

// Relations for Drizzle's relational query API (`db.query.*`). No SQL effect.

export const usersRelations = relations(users, ({ many, one }) => ({
  sessions: many(sessions),
  addresses: many(addresses),
  orders: many(orders),
  cart: one(carts, { fields: [users.id], references: [carts.userId] }),
  wishlistItems: many(wishlistItems),
  reviews: many(reviews),
  questions: many(productQuestions, { relationName: "questionAuthor" }),
  pointLedger: many(pointLedger),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const passwordResetTokensRelations = relations(
  passwordResetTokens,
  ({ one }) => ({
    user: one(users, {
      fields: [passwordResetTokens.userId],
      references: [users.id],
    }),
  }),
);

export const addressesRelations = relations(addresses, ({ one }) => ({
  user: one(users, { fields: [addresses.userId], references: [users.id] }),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  parent: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: "categoryTree",
  }),
  children: many(categories, { relationName: "categoryTree" }),
  products: many(products),
}));

export const brandsRelations = relations(brands, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  brand: one(brands, { fields: [products.brandId], references: [brands.id] }),
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  variants: many(variants),
  images: many(productImages),
  attributes: many(productAttributes),
  reviews: many(reviews),
  questions: many(productQuestions),
}));

export const productAttributesRelations = relations(
  productAttributes,
  ({ one }) => ({
    product: one(products, {
      fields: [productAttributes.productId],
      references: [products.id],
    }),
  }),
);

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, {
    fields: [productImages.productId],
    references: [products.id],
  }),
}));

export const variantsRelations = relations(variants, ({ one, many }) => ({
  product: one(products, {
    fields: [variants.productId],
    references: [products.id],
  }),
  image: one(productImages, {
    fields: [variants.imageId],
    references: [productImages.id],
  }),
  flashSaleItems: many(flashSaleItems),
  inventoryMovements: many(inventoryMovements),
}));

export const inventoryMovementsRelations = relations(
  inventoryMovements,
  ({ one }) => ({
    variant: one(variants, {
      fields: [inventoryMovements.variantId],
      references: [variants.id],
    }),
    actor: one(users, {
      fields: [inventoryMovements.actorId],
      references: [users.id],
    }),
  }),
);

export const stockSubscriptionsRelations = relations(
  stockSubscriptions,
  ({ one }) => ({
    variant: one(variants, {
      fields: [stockSubscriptions.variantId],
      references: [variants.id],
    }),
    user: one(users, {
      fields: [stockSubscriptions.userId],
      references: [users.id],
    }),
  }),
);

export const flashSalesRelations = relations(flashSales, ({ many }) => ({
  items: many(flashSaleItems),
}));

export const flashSaleItemsRelations = relations(flashSaleItems, ({ one }) => ({
  flashSale: one(flashSales, {
    fields: [flashSaleItems.flashSaleId],
    references: [flashSales.id],
  }),
  variant: one(variants, {
    fields: [flashSaleItems.variantId],
    references: [variants.id],
  }),
}));

export const couponsRelations = relations(coupons, ({ many }) => ({
  redemptions: many(couponRedemptions),
}));

export const couponRedemptionsRelations = relations(
  couponRedemptions,
  ({ one }) => ({
    coupon: one(coupons, {
      fields: [couponRedemptions.couponId],
      references: [coupons.id],
    }),
    user: one(users, {
      fields: [couponRedemptions.userId],
      references: [users.id],
    }),
    order: one(orders, {
      fields: [couponRedemptions.orderId],
      references: [orders.id],
    }),
  }),
);

export const cartsRelations = relations(carts, ({ one, many }) => ({
  user: one(users, { fields: [carts.userId], references: [users.id] }),
  items: many(cartItems),
}));

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  cart: one(carts, { fields: [cartItems.cartId], references: [carts.id] }),
  variant: one(variants, {
    fields: [cartItems.variantId],
    references: [variants.id],
  }),
}));

export const wishlistItemsRelations = relations(wishlistItems, ({ one }) => ({
  user: one(users, { fields: [wishlistItems.userId], references: [users.id] }),
  product: one(products, {
    fields: [wishlistItems.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, { fields: [orders.userId], references: [users.id] }),
  items: many(orderItems),
  events: many(orderEvents),
  payments: many(payments),
  returnRequests: many(returnRequests),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  variant: one(variants, {
    fields: [orderItems.variantId],
    references: [variants.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
  flashSaleItem: one(flashSaleItems, {
    fields: [orderItems.flashSaleItemId],
    references: [flashSaleItems.id],
  }),
}));

export const orderEventsRelations = relations(orderEvents, ({ one }) => ({
  order: one(orders, {
    fields: [orderEvents.orderId],
    references: [orders.id],
  }),
  actor: one(users, { fields: [orderEvents.actorId], references: [users.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  product: one(products, {
    fields: [reviews.productId],
    references: [products.id],
  }),
  user: one(users, { fields: [reviews.userId], references: [users.id] }),
  order: one(orders, { fields: [reviews.orderId], references: [orders.id] }),
}));

export const productQuestionsRelations = relations(
  productQuestions,
  ({ one }) => ({
    product: one(products, {
      fields: [productQuestions.productId],
      references: [products.id],
    }),
    user: one(users, {
      fields: [productQuestions.userId],
      references: [users.id],
      relationName: "questionAuthor",
    }),
    answeredByUser: one(users, {
      fields: [productQuestions.answeredBy],
      references: [users.id],
    }),
  }),
);

export const returnRequestsRelations = relations(
  returnRequests,
  ({ one, many }) => ({
    order: one(orders, {
      fields: [returnRequests.orderId],
      references: [orders.id],
    }),
    user: one(users, {
      fields: [returnRequests.userId],
      references: [users.id],
    }),
    items: many(returnItems),
  }),
);

export const returnItemsRelations = relations(returnItems, ({ one }) => ({
  returnRequest: one(returnRequests, {
    fields: [returnItems.returnRequestId],
    references: [returnRequests.id],
  }),
  orderItem: one(orderItems, {
    fields: [returnItems.orderItemId],
    references: [orderItems.id],
  }),
}));

export const pointLedgerRelations = relations(pointLedger, ({ one }) => ({
  user: one(users, { fields: [pointLedger.userId], references: [users.id] }),
  order: one(orders, {
    fields: [pointLedger.orderId],
    references: [orders.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(users, { fields: [auditLogs.actorId], references: [users.id] }),
}));
