import { z } from "zod";

import { COUPON_CODE_PATTERN, normalizeCouponCode } from "@/lib/domain/coupon";
import { BANNER_PLACEMENTS, COUPON_TYPES } from "@/lib/domain/enums";
import { PRODUCT_LIMITS } from "@/lib/domain/product-rules";

import {
  formAmount,
  formChecked,
  formDateTime,
  formId,
  line,
  optionalFormAmount,
  optionalFormDateTime,
  optionalLine,
} from "./common";

const MONEY = { min: 0, max: PRODUCT_LIMITS.price };
const COUNT = { min: 1, max: 1_000_000 };

export const couponSchema = z.object({
  id: formId.optional(),
  code: z
    .string({ error: "Nhập mã" })
    .transform(normalizeCouponCode)
    .pipe(
      z
        .string()
        .min(3, "Từ 3 đến 40 ký tự")
        .max(40, "Từ 3 đến 40 ký tự")
        .regex(
          COUPON_CODE_PATTERN,
          "Chỉ gồm chữ không dấu, số, gạch ngang và gạch dưới",
        ),
    ),
  description: optionalLine(200),
  type: z.enum(COUPON_TYPES, { error: "Chọn loại mã" }),
  value: optionalFormAmount("mức giảm", MONEY),
  maxDiscount: optionalFormAmount("mức giảm tối đa", { ...MONEY, min: 1000 }),
  minSubtotal: optionalFormAmount("đơn tối thiểu", MONEY).transform(
    (value) => value ?? 0,
  ),
  startsAt: formDateTime("lúc bắt đầu"),
  endsAt: formDateTime("lúc kết thúc"),
  usageLimit: optionalFormAmount("tổng lượt dùng", COUNT),
  perUserLimit: formAmount("số lượt mỗi khách", { min: 1, max: 1000 }),
  appliesToFlashSale: formChecked,
  isActive: formChecked,
});
export type CouponInput = z.output<typeof couponSchema>;

/** A page of this shop: "/flash-sale", "/c/switch?sort=newest". */
const shopPath = z
  .string({ error: "Nhập trang khi bấm vào" })
  .trim()
  .min(1, "Nhập trang khi bấm vào")
  .max(500, "Tối đa 500 ký tự")
  .regex(
    /^\/(?![/\\])[^\s\\]*$/,
    "Nhập đường dẫn trong cửa hàng, bắt đầu bằng /, ví dụ /c/switch",
  );

export const bannerSchema = z
  .object({
    id: formId.optional(),
    title: line("Nhập tiêu đề", 160),
    subtitle: optionalLine(255),
    imageUrl: z
      .string({ error: "Tải ảnh lên" })
      .min(1, "Tải ảnh lên")
      .max(500, "Ảnh không hợp lệ"),
    linkUrl: shopPath,
    placement: z.enum(BANNER_PLACEMENTS, { error: "Chọn vị trí" }),
    sort: formAmount("thứ tự", { min: 0, max: 9999 }),
    startsAt: optionalFormDateTime("lúc bắt đầu"),
    endsAt: optionalFormDateTime("lúc kết thúc"),
    isActive: formChecked,
  })
  .refine(({ startsAt, endsAt }) => !startsAt || !endsAt || endsAt > startsAt, {
    path: ["endsAt"],
    message: "Phải sau lúc bắt đầu",
  });
export type BannerInput = z.output<typeof bannerSchema>;

export const flashSaleSchema = z
  .object({
    id: formId.optional(),
    name: line("Nhập tên flash sale", 160),
    startsAt: formDateTime("lúc bắt đầu"),
    endsAt: formDateTime("lúc kết thúc"),
  })
  .refine(({ startsAt, endsAt }) => endsAt > startsAt, {
    path: ["endsAt"],
    message: "Phải sau lúc bắt đầu",
  });
export type FlashSaleInput = z.output<typeof flashSaleSchema>;

export const flashSaleSwitchSchema = z.object({
  id: formId,
  isActive: formChecked,
});

export const flashItemSchema = z.object({
  flashSaleId: formId,
  variantId: formId,
  salePrice: formAmount("giá flash sale", { ...MONEY, min: 1000 }),
  quota: formAmount("số suất", { min: 1, max: PRODUCT_LIMITS.stock }),
});
export type FlashItemInput = z.output<typeof flashItemSchema>;

export const flashItemKeySchema = flashItemSchema.pick({
  flashSaleId: true,
  variantId: true,
});
