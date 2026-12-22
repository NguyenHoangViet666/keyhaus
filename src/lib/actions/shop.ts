"use server";

import { refresh } from "next/cache";

import { getCurrentUser, requireUser } from "@/lib/auth/dal";
import { safeNextPath } from "@/lib/auth/safe-redirect";
import { setWishlisted, subscribeToStock } from "@/lib/shop/service";
import { fieldErrorsOf } from "@/lib/validation/common";
import { stockSubscriptionSchema, wishlistSchema } from "@/lib/validation/shop";

import {
  fail,
  INVALID_INPUT,
  type ActionResult,
  type FormState,
} from "./types";

/**
 * Catalog actions for customers. Wishlist and stock subscriptions are read
 * per request, never from the shared cache, so no tag has to be updated.
 */

/** Saves or removes a product. Signed-out visitors end up on the login page. */
export async function setWishlistAction(input: {
  productId: number;
  wanted: boolean;
  path: string;
}): Promise<ActionResult<{ wishlisted: boolean }>> {
  const parsed = wishlistSchema.safeParse(input);
  if (!parsed.success) return fail("Sản phẩm không hợp lệ.");
  const { productId, wanted, path } = parsed.data;

  const user = await requireUser(safeNextPath(path, "/account/wishlist"));
  const result = await setWishlisted(user.id, productId, wanted);
  if (!result.ok) return fail("Sản phẩm này không còn bán.");
  // The page may show the saved state in several places.
  refresh();
  return {
    ok: true,
    data: { wishlisted: wanted },
    message: wanted ? "Đã lưu vào danh sách yêu thích." : "Đã bỏ yêu thích.",
  };
}

const SUBSCRIBE_ERRORS = {
  not_found: "Sản phẩm này không còn bán.",
  in_stock: "Biến thể này vừa có hàng trở lại. Tải lại trang để mua.",
  too_many: "Email này đang chờ quá nhiều sản phẩm. Thử lại sau khi có hàng.",
} as const;

/** "Báo khi có hàng": public form, signed-in customers are linked to it. */
export async function subscribeStockAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = formData.get("email");
  const values = {
    email: typeof email === "string" ? email.trim().slice(0, 191) : "",
  };
  const parsed = stockSubscriptionSchema.safeParse(
    Object.fromEntries(formData),
  );
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    return fail(
      fieldErrors.email ? INVALID_INPUT : "Biến thể này không hợp lệ.",
      { fieldErrors, values },
    );
  }

  const user = await getCurrentUser();
  const result = await subscribeToStock(parsed.data, user?.id ?? null);
  if (!result.ok) return fail(SUBSCRIBE_ERRORS[result.reason], { values });
  return {
    ok: true,
    data: undefined,
    message: `Có hàng lại, KeyHaus gửi email tới ${parsed.data.email}.`,
  };
}
