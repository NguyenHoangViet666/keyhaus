/**
 * Business vocabulary shared by the database schema, domain rules and UI.
 * Plain constants only: no Next.js, no database imports (PLAN 3.1).
 */

export const USER_ROLES = ["customer", "staff", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

/** Attribute keys used for storefront filters (PLAN 5.2, `product_attributes`). */
export const PRODUCT_ATTRIBUTE_KEYS = [
  "layout",
  "connectivity",
  "hotswap",
  "switch_type",
  "mount",
  "material",
  "size",
] as const;
export type ProductAttributeKey = (typeof PRODUCT_ATTRIBUTE_KEYS)[number];

export const PRODUCT_ATTRIBUTE_LABELS: Record<ProductAttributeKey, string> = {
  layout: "Layout",
  connectivity: "Kết nối",
  hotswap: "Hot-swap",
  switch_type: "Loại switch",
  mount: "Kiểu mount",
  material: "Chất liệu",
  size: "Kích thước",
};

export const INVENTORY_REASONS = [
  "initial",
  "restock",
  "order",
  "order_cancel",
  "return",
  "adjustment",
] as const;
export type InventoryReason = (typeof INVENTORY_REASONS)[number];

export const BANNER_PLACEMENTS = ["home_hero", "home_strip"] as const;
export type BannerPlacement = (typeof BANNER_PLACEMENTS)[number];

export const COUPON_TYPES = ["percent", "fixed", "free_shipping"] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

/** Order lifecycle (PLAN 6.5). */
export const ORDER_STATUSES = [
  "pending_payment",
  "pending",
  "confirmed",
  "shipping",
  "delivered",
  "completed",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ["cod", "vnpay"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = [
  "unpaid",
  "paid",
  "refunded",
  "failed",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_PROVIDERS = ["vnpay", "mock"] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export const PAYMENT_TXN_STATUSES = ["pending", "success", "failed"] as const;
export type PaymentTxnStatus = (typeof PAYMENT_TXN_STATUSES)[number];

export const REVIEW_STATUSES = ["published", "hidden"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const QUESTION_STATUSES = ["pending", "published", "hidden"] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

export const RETURN_REASONS = [
  "defective",
  "wrong_item",
  "not_as_described",
  "changed_mind",
  "other",
] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];

export const RETURN_STATUSES = [
  "requested",
  "approved",
  "rejected",
  "received",
  "refunded",
] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

export const POINT_REASONS = [
  "order_earned",
  "order_redeemed",
  "order_cancel_refund",
  "order_cancel_revoke",
  "return_revoke",
  "admin_adjust",
] as const;
export type PointReason = (typeof POINT_REASONS)[number];

export const OUTBOX_EMAIL_STATUSES = [
  "queued",
  "sent",
  "failed",
  "dev",
] as const;
export type OutboxEmailStatus = (typeof OUTBOX_EMAIL_STATUSES)[number];
