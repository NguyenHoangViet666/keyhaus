"use server";

import { refresh } from "next/cache";

import { getCurrentUser } from "@/lib/auth/dal";
import { generateToken } from "@/lib/auth/tokens";
import {
  clearCouponCookie,
  currentCartOwner,
  readCartToken,
  setCartCookie,
  setCouponCookie,
} from "@/lib/cart/cookies";
import {
  acceptCartPrice,
  addToCart,
  removeFromCart,
  setCartQuantity,
  type CartChange,
  type CartOwner,
} from "@/lib/cart/service";
import { readCart } from "@/lib/data/cart";
import {
  cartQuantitySchema,
  cartVariantSchema,
  couponFormSchema,
} from "@/lib/validation/cart";
import { fieldErrorsOf } from "@/lib/validation/common";

import { fail, type ActionResult, type FormState } from "./types";

/**
 * Cart actions (PLAN 6.10). Visitors have a cart too, so none of these calls
 * `requireUser`: the owner is the session's user, or else the `kh_cart`
 * cookie, and an action only ever reaches that owner's cart. The browser
 * sends a variant, a quantity or a coupon code, never a price.
 *
 * Carts are read per request and never cached: no tag to update. `refresh()`
 * brings the new cart back in the same response, also after a refusal,
 * because the page was then showing old stock.
 */

const INVALID = "Sản phẩm hoặc số lượng không hợp lệ.";
const EMPTY = "Giỏ hàng đang trống.";

const answer = (change: CartChange): ActionResult =>
  change.ok ? { ok: true, data: undefined } : fail(change.message);

/** A guest's cart lives 30 days from its last change. */
async function keepGuestCart(owner: CartOwner): Promise<void> {
  if ("guestToken" in owner) await setCartCookie(owner.guestToken);
}

export async function addToCartAction(input: {
  variantId: number;
  quantity: number;
}): Promise<ActionResult> {
  const parsed = cartQuantitySchema.safeParse(input);
  if (!parsed.success) return fail(INVALID);

  const user = await getCurrentUser();
  const owner: CartOwner = user
    ? { userId: user.id }
    : { guestToken: (await readCartToken()) ?? generateToken() };
  const change = await addToCart(owner, parsed.data, new Date());
  if (change.ok) await keepGuestCart(owner);
  refresh();
  return answer(change);
}

/** Runs a change on the cart this browser already has. */
async function changeCart(
  run: (owner: CartOwner) => Promise<CartChange>,
): Promise<ActionResult> {
  const owner = await currentCartOwner();
  const change: CartChange = owner
    ? await run(owner)
    : { ok: false, reason: "not_found", message: EMPTY };
  if (owner && change.ok) await keepGuestCart(owner);
  refresh();
  return answer(change);
}

export async function setCartQuantityAction(input: {
  variantId: number;
  quantity: number;
}): Promise<ActionResult> {
  const parsed = cartQuantitySchema.safeParse(input);
  if (!parsed.success) return fail(INVALID);
  return changeCart((owner) => setCartQuantity(owner, parsed.data, new Date()));
}

export async function removeFromCartAction(input: {
  variantId: number;
}): Promise<ActionResult> {
  const parsed = cartVariantSchema.safeParse(input);
  if (!parsed.success) return fail(INVALID);
  return changeCart(async (owner) => {
    await removeFromCart(owner, parsed.data.variantId, new Date());
    return { ok: true };
  });
}

/** "Đồng ý giá mới" on a line whose price changed. */
export async function acceptCartPriceAction(input: {
  variantId: number;
}): Promise<ActionResult> {
  const parsed = cartVariantSchema.safeParse(input);
  if (!parsed.success) return fail(INVALID);
  return changeCart((owner) =>
    acceptCartPrice(owner, parsed.data.variantId, new Date()),
  );
}

/**
 * Checks a coupon against the current cart and remembers its code. Only the
 * code is stored: the discount is computed again on every read, and the
 * checkout validates everything once more (PLAN 6.3).
 */
export async function applyCouponAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const raw = formData.get("code");
  const values = {
    code: typeof raw === "string" ? raw.trim().slice(0, 40) : "",
  };
  const parsed = couponFormSchema.safeParse({ code: raw ?? undefined });
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    return fail(fieldErrors.code?.[0] ?? INVALID, { fieldErrors, values });
  }

  const { code } = parsed.data;
  const owner = await currentCartOwner();
  const cart = owner
    ? await readCart(owner, { couponCode: code, now: new Date() })
    : null;
  if (!cart?.coupon) return fail(EMPTY, { values });
  const { applied, notNeeded, message: note } = cart.coupon;
  if (!applied && !notNeeded) {
    const message = note ?? "Không dùng được mã này";
    return fail(message, { fieldErrors: { code: [message] }, values });
  }

  await setCouponCookie(code);
  refresh();
  return {
    ok: true,
    data: undefined,
    message: notNeeded
      ? `Đã lưu mã ${code}. ${note}.`
      : `Đã áp dụng mã ${code}.`,
  };
}

export async function removeCouponAction(): Promise<ActionResult> {
  await clearCouponCookie();
  refresh();
  return { ok: true, data: undefined };
}
