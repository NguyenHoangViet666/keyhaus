import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";

/**
 * `kh_checkout` remembers the address and the points picked on the checkout
 * page, the way `kh_coupon` remembers the code: the page is then always
 * computed as a whole on the server. It comes back from the browser, so it
 * is only a wish: the address must be one of the customer's, the points go
 * through every rule again. Gone when the browser closes, after an order and
 * at sign-out. Writing works in Server Actions only.
 */

export const CHECKOUT_COOKIE = "kh_checkout";

export type CheckoutChoice = { addressId: number | null; points: number };

const NOTHING: CheckoutChoice = { addressId: null, points: 0 };

const schema = z
  .string()
  .regex(/^\d{1,15}\.\d{1,9}$/)
  .transform((value): CheckoutChoice => {
    const [addressId = 0, points = 0] = value.split(".").map(Number);
    return { addressId: addressId === 0 ? null : addressId, points };
  });

export async function readCheckoutChoice(): Promise<CheckoutChoice> {
  const value = (await cookies()).get(CHECKOUT_COOKIE)?.value;
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : NOTHING;
}

export async function setCheckoutChoice(choice: CheckoutChoice): Promise<void> {
  (await cookies()).set(
    CHECKOUT_COOKIE,
    `${choice.addressId ?? 0}.${choice.points}`,
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  );
}

export async function clearCheckoutChoice(): Promise<void> {
  (await cookies()).delete(CHECKOUT_COOKIE);
}
