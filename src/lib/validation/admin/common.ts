import { z } from "zod";

import { fromVnInput } from "@/lib/domain/datetime";

import { formNumber } from "../common";
import { idSchema } from "../shop";

/** Building blocks of the admin forms: every value arrives as text. */

export const formId = z
  .string({ error: "Thiếu mã bản ghi" })
  .pipe(formNumber)
  .pipe(idSchema);

/** Empty text counts as "not filled in". */
export const blankToNull = <S extends z.ZodType<unknown, string>>(schema: S) =>
  z
    .string()
    .optional()
    .transform((value) => value?.trim() ?? "")
    .pipe(z.union([z.literal("").transform(() => null), schema]));

const plainNumber = (value: string) => value.replace(/[.\s₫]/g, "");

/** "1.190.000" and "1190000" are the same amount. */
export const formAmount = (
  what: string,
  { min, max }: { min: number; max: number },
) =>
  z
    .string({ error: `Nhập ${what}` })
    .transform(plainNumber)
    .pipe(
      z
        .string()
        .min(1, `Nhập ${what}`)
        .regex(/^\d{1,12}$/, "Nhập số nguyên, ví dụ 150000"),
    )
    .transform(Number)
    .pipe(
      z
        .number()
        .min(min, `Từ ${min.toLocaleString("vi-VN")} trở lên`)
        .max(max, `Tối đa ${max.toLocaleString("vi-VN")}`),
    );

export const optionalFormAmount = (
  what: string,
  range: { min: number; max: number },
) => blankToNull(formAmount(what, range));

/** "+5", "-3": a change, never 0. */
export const formDelta = (what: string, max: number) =>
  z
    .string({ error: `Nhập ${what}` })
    .transform((value) => plainNumber(value).replace(/^[−–]/, "-"))
    .pipe(
      z
        .string()
        .min(1, `Nhập ${what}`)
        .regex(/^[+-]?\d{1,9}$/, "Nhập số nguyên, ví dụ 5 hoặc -5"),
    )
    .transform(Number)
    .pipe(
      z
        .number()
        .refine((value) => value !== 0, "Nhập số khác 0")
        .refine(
          (value) => Math.abs(value) <= max,
          `Tối đa ${max.toLocaleString("vi-VN")} mỗi lần`,
        ),
    );

/** Text of several lines that has to be there. */
export const formText = (what: string, max: number) =>
  z
    .string({ error: `Nhập ${what}` })
    .transform((value) => value.replace(/\r\n/g, "\n").trim())
    .pipe(
      z
        .string()
        .min(1, `Nhập ${what}`)
        .max(max, `Tối đa ${max.toLocaleString("vi-VN")} ký tự`),
    );

/** A checkbox: sent as "on", or not at all. */
export const formChecked = z
  .string()
  .optional()
  .transform((value) => value === "on");

/** `<input type="datetime-local">`, Vietnam time. */
export const formDateTime = (what: string) =>
  z
    .string({ error: `Chọn ${what}` })
    .min(1, `Chọn ${what}`)
    .transform((value, ctx) => {
      const date = fromVnInput(value);
      if (!date) {
        ctx.addIssue({ code: "custom", message: `Chọn ${what}` });
        return z.NEVER;
      }
      return date;
    });

export const optionalFormDateTime = (what: string) =>
  blankToNull(formDateTime(what));
