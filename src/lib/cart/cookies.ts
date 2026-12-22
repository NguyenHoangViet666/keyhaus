import "server-only";

import { cookies } from "next/headers";

import { getCurrentUser } from "@/lib/auth/dal";
import { isWellFormedToken } from "@/lib/auth/session-config";
import { couponCodeSchema } from "@/lib/validation/cart";

import type { CartOwner } from "./service";

/**
 * Cart cookies (PLAN 6.10): `kh_cart` identifies the cart of a visitor who
 * is not signed in, `kh_coupon` remembers the code typed in the cart. Both
 * come from the browser, so neither is trusted: the token only opens a cart
 * whose hash is stored, the code goes through every coupon check again each
 * time it is used. Writing works in Server Actions only.
 */

export const CART_COOKIE = "kh_cart";
export const COUPON_COOKIE = "kh_coupon";

const DAY_S = 24 * 60 * 60;

const options = (days: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: days * DAY_S,
});

export async function readCartToken(): Promise<string | null> {
  const value = (await cookies()).get(CART_COOKIE)?.value;
  return isWellFormedToken(value) ? value : null;
}

/** 30 days, counted again from every change to the cart. */
export async function setCartCookie(token: string): Promise<void> {
  (await cookies()).set(CART_COOKIE, token, options(30));
}

export async function clearCartCookie(): Promise<void> {
  (await cookies()).delete(CART_COOKIE);
}

export async function readCouponCode(): Promise<string | null> {
  const value = (await cookies()).get(COUPON_COOKIE)?.value;
  const parsed = couponCodeSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function setCouponCookie(code: string): Promise<void> {
  (await cookies()).set(COUPON_COOKIE, code, options(7));
}

export async function clearCouponCookie(): Promise<void> {
  (await cookies()).delete(COUPON_COOKIE);
}

/** Whose cart this request works on; null when there is none yet. */
export async function currentCartOwner(): Promise<CartOwner | null> {
  const user = await getCurrentUser();
  if (user) return { userId: user.id };
  const guestToken = await readCartToken();
  return guestToken ? { guestToken } : null;
}
