/**
 * The cart as the browser sees it. Plain JSON values, no server imports.
 * Every amount was computed on the server for this one read.
 */
import type { LineProblem } from "@/lib/domain/cart";

import type { ImageDTO } from "./catalog-types";

/** "2 × 220.000₫": a line has two of these when a flash sale covers part of it. */
export type CartPriceDTO = {
  quantity: number;
  unitPrice: number;
  originalPrice: number | null;
  flashSale: boolean;
};

export type CartLineDTO = {
  variantId: number;
  productName: string;
  variantName: string;
  sku: string;
  /** For the link to the product page; null when that page is gone. */
  slug: string | null;
  image: ImageDTO | null;
  quantity: number;
  /** `min(10, stock)`; 0 when it cannot be ordered at all. */
  maxQuantity: number;
  prices: CartPriceDTO[];
  /** null while `problem` keeps the line out of the totals. */
  lineTotal: number | null;
  problem: { code: LineProblem; message: string } | null;
  /** "Giá đã thay đổi từ X thành Y", until the customer accepts it. */
  priceChange: string | null;
};

export type CartCouponDTO = {
  code: string;
  applied: boolean;
  /** Valid, but it would change nothing: kept until the order needs it. */
  notNeeded?: true;
  /** Why it does not apply right now. */
  message: string | null;
};

export type CartView = {
  /** Newest first. */
  lines: CartLineDTO[];
  /** Units in the cart, for the header badge. */
  units: number;
  /** Lines the customer has to fix before ordering. */
  blockedLines: number;
  coupon: CartCouponDTO | null;
  subtotal: number;
  couponDiscount: number;
  /** null: depends on the address, not part of `total`. */
  shippingFee: number | null;
  total: number;
  /** What is missing for free shipping, 0 when it is reached. */
  toFreeShipping: number;
  pointsEarned: number;
};

export const EMPTY_CART: CartView = {
  lines: [],
  units: 0,
  blockedLines: 0,
  coupon: null,
  subtotal: 0,
  couponDiscount: 0,
  shippingFee: null,
  total: 0,
  toFreeShipping: 0,
  pointsEarned: 0,
};
