import { z } from "zod";

import { isWellFormedToken } from "../auth/session-config";
import {
  emailSchema,
  existingPasswordSchema,
  fullNameSchema,
  newPasswordSchema,
  optionalVnPhoneSchema,
} from "./common";

/** Hidden `next` field: validated again by `safeNextPath`, so only bounded here. */
const nextFieldSchema = z.string().max(512).optional().catch(undefined);

export const registerSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  password: newPasswordSchema,
  next: nextFieldSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: existingPasswordSchema,
  next: nextFieldSchema,
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetTokenSchema = z
  .string({ error: "Liên kết không hợp lệ" })
  .refine(isWellFormedToken, { error: "Liên kết không hợp lệ" });

export const resetPasswordSchema = z.object({
  token: resetTokenSchema,
  password: newPasswordSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: existingPasswordSchema,
    newPassword: newPasswordSchema,
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    path: ["newPassword"],
    error: "Mật khẩu mới phải khác mật khẩu hiện tại",
  });

export const profileSchema = z.object({
  fullName: fullNameSchema,
  phone: optionalVnPhoneSchema,
});
export type ProfileInput = z.infer<typeof profileSchema>;
