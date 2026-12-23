import "server-only";

import { readCart } from "@/lib/data/cart";

import { clearCartCookie, readCartToken, setCartCookie } from "./cookies";
import { mergeGuestCart } from "./service";

/**
 * Brings the guest cart of this browser into the cart of the user who is
 * signed in now (PLAN 6.10). Returns how many products did not fit: they stay
 * in the guest cart, its cookie stays too, and `/cart` lists them.
 */
export async function adoptGuestCart(userId: number): Promise<number> {
  const guestToken = await readCartToken();
  if (!guestToken) return 0;
  const now = new Date();
  await mergeGuestCart(guestToken, userId, now);
  const left = await readCart({ guestToken }, { couponCode: null, now });
  if (left.lines.length > 0) await setCartCookie(guestToken);
  else await clearCartCookie();
  return left.lines.length;
}
