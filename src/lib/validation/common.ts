import { z } from "zod";

/**
 * Field schemas reused by several forms. Messages are short Vietnamese
 * sentences that say what to fix (PLAN 3.2).
 */

/** Trimmed, lowercase email that fits `users.email` (varchar 191). */
export const emailSchema = z
  .string({ error: "Nhập email" })
  .trim()
  .toLowerCase()
  .min(1, "Nhập email")
  .max(191, "Email quá dài")
  .pipe(z.email({ error: "Email chưa đúng định dạng, ví dụ ten@gmail.com" }));

/** Person name: spaces collapsed, 2–120 characters. */
export const fullNameSchema = z
  .string({ error: "Nhập họ và tên" })
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(1, "Nhập họ và tên")
      .min(2, "Họ và tên quá ngắn")
      .max(120, "Họ và tên tối đa 120 ký tự"),
  );

const PHONE_MESSAGE = "Số điện thoại chưa đúng, ví dụ 0912 345 678";

/**
 * Vietnamese phone number, normalised to the domestic form `0xxxxxxxxx`:
 * mobile (03/05/07/08/09 + 8 digits) or landline (02 + 9 digits).
 * Accepts spaces, dots, dashes and a +84 / 84 prefix.
 */
export const vnPhoneSchema = z
  .string({ error: "Nhập số điện thoại" })
  .transform((value) => value.replace(/[\s.\-()]/g, ""))
  .transform((value) => value.replace(/^(?:\+84|84)(?=[1-9]\d{8,9}$)/, "0"))
  .pipe(
    z
      .string()
      .min(1, "Nhập số điện thoại")
      .regex(/^0(?:[35789]\d{8}|2\d{9})$/, PHONE_MESSAGE),
  );

/** Optional phone: blank means "not set" (null). */
export const optionalVnPhoneSchema = z
  .string()
  .optional()
  .transform((value) => (value ?? "").trim())
  .pipe(z.union([z.literal("").transform(() => null), vnPhoneSchema]));

/** bcrypt only looks at the first 72 bytes of a password. */
const MAX_PASSWORD_BYTES = 72;
const utf8Length = (value: string) => new TextEncoder().encode(value).length;

/**
 * New password rule (PLAN 7.2): at least 8 characters with both letters and
 * digits. Not trimmed: spaces are allowed and count.
 */
export const newPasswordSchema = z
  .string({ error: "Nhập mật khẩu" })
  .min(1, "Nhập mật khẩu")
  .min(8, "Mật khẩu cần ít nhất 8 ký tự")
  .refine((value) => utf8Length(value) <= MAX_PASSWORD_BYTES, {
    error: "Mật khẩu quá dài, tối đa 72 ký tự",
  })
  .refine((value) => /\p{L}/u.test(value) && /\p{Nd}/u.test(value), {
    error: "Mật khẩu cần có cả chữ và số",
  });

/** A password being checked (login, current password): any non-empty value. */
export const existingPasswordSchema = z
  .string({ error: "Nhập mật khẩu" })
  .min(1, "Nhập mật khẩu")
  .max(200, "Mật khẩu không đúng");

/** Whole number sent by a form field. */
export const formNumber = z
  .string()
  .regex(/^\d{1,15}$/)
  .transform(Number);

/** One line of text: spaces collapsed, no line breaks. */
export const lineSchema = (empty: string, max: number, tooLong: string) =>
  z
    .string({ error: empty })
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(1, empty).max(max, tooLong));

/** Optional text of several lines; blank means null. */
export const optionalNoteSchema = (max: number, tooLong: string) =>
  z
    .string()
    .optional()
    .transform((value) => (value ?? "").replace(/\r\n/g, "\n").trim())
    .pipe(z.string().max(max, tooLong))
    .transform((value) => (value === "" ? null : value));

/** zod issues -> `{ field: [messages] }` for `ActionResult.fieldErrors`. */
export function fieldErrorsOf(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}
