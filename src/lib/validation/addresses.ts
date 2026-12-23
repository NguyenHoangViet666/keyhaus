import { z } from "zod";

import { isProvinceCode } from "@/lib/geo/provinces";

import { fullNameSchema, lineSchema, vnPhoneSchema } from "./common";

/** Address form (PLAN 6.8): province, ward, street. No district level. */
export const addressSchema = z.object({
  recipientName: fullNameSchema,
  phone: vnPhoneSchema,
  provinceCode: z
    .string({ error: "Chọn tỉnh, thành phố" })
    .refine(isProvinceCode, { error: "Chọn tỉnh, thành phố" }),
  ward: lineSchema(
    "Nhập xã, phường hoặc đặc khu",
    120,
    "Tên xã, phường tối đa 120 ký tự",
  ),
  street: lineSchema(
    "Nhập số nhà, tên đường",
    255,
    "Số nhà, tên đường tối đa 255 ký tự",
  ),
  /** A ticked checkbox sends "on", an empty one nothing. */
  isDefault: z
    .literal("on")
    .optional()
    .transform((value) => value === "on"),
});
