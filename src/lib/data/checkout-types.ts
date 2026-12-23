/**
 * The checkout page as the browser sees it. Plain JSON values, no server
 * imports. Every amount was computed on the server for this one read.
 */
import type { AddressDTO } from "./address-types";
import type { CartView } from "./cart-types";

export type CheckoutPoints = {
  balance: number;
  /** Most points this order can take; 0 when it cannot take any. */
  max: number;
  used: number;
  /** Why fewer points than asked for are used. */
  problem: string | null;
};

export type CheckoutView = {
  /** New with every read, so a form sent twice still gives one order. */
  idempotencyKey: string;
  /** Fingerprint of everything below; null while nothing can be ordered. */
  quote: string | null;
  addresses: AddressDTO[];
  /** The chosen address, the default one at first. */
  addressId: number | null;
  /** Lines, coupon and totals, with points and shipping included. */
  cart: CartView;
  points: CheckoutPoints;
  pointsDiscount: number;
};
