import { z } from "zod";

import { COUPON_CODE_PATTERN, normalizeCouponCode } from "@/lib/domain/coupon";
import { MAX_QUANTITY_PER_LINE } from "@/lib/domain/stock";

import { idSchema } from "./shop";

/**
 * What the browser may send about a cart: which variant and how many, or a
 * coupon code. Prices, stock and flash-sale limits are always read again on
 * the server (PLAN 6.2).
 */

export const cartVariantSchema = z.object({ variantId: idSchema });

export const cartQuantitySchema = cartVariantSchema.extend({
  quantity: z
    .number()
    .int()
    .min(1)
    .max(MAX_QUANTITY_PER_LINE, {
      error: `Mỗi biến thể mua tối đa ${MAX_QUANTITY_PER_LINE} chiếc một đơn.`,
    }),
});
export type CartQuantityInput = z.infer<typeof cartQuantitySchema>;

const UNKNOWN_CODE = "Mã giảm giá không tồn tại";

/**
 * Coupon code from the form or the `kh_coupon` cookie. Letters, digits, "-"
 * and "_" only: the database would also match "CHÀOBẠN" to "CHAOBAN".
 */
export const couponCodeSchema = z
  .string({ error: "Nhập mã giảm giá" })
  .max(200, UNKNOWN_CODE)
  .transform(normalizeCouponCode)
  .pipe(
    z
      .string()
      .min(1, "Nhập mã giảm giá")
      .max(40, UNKNOWN_CODE)
      // An empty field already has its message.
      .refine(
        (code) => code === "" || COUPON_CODE_PATTERN.test(code),
        UNKNOWN_CODE,
      ),
  );

export const couponFormSchema = z.object({ code: couponCodeSchema });
