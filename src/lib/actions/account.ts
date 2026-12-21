"use server";

import { refresh } from "next/cache";

import { requireSession, requireUser } from "@/lib/auth/dal";
import { changePassword, updateProfile } from "@/lib/auth/service";
import { changePasswordSchema, profileSchema } from "@/lib/validation/auth";
import { fieldErrorsOf } from "@/lib/validation/common";

import { fail, INVALID_INPUT, type FormState } from "./types";

/**
 * Signed-in account actions (PLAN 8.2): zod -> requireUser -> rules.
 * User data is read per request (never `'use cache'`), so there is no tag to
 * update; `refresh()` re-renders the current page so the header shows the
 * new name straight away.
 */

const text = (formData: FormData, name: string, max = 120) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
};

export async function updateProfileAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    fullName: text(formData, "fullName"),
    phone: text(formData, "phone", 30),
  };
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return fail(INVALID_INPUT, {
      fieldErrors: fieldErrorsOf(parsed.error),
      values,
    });
  }

  const user = await requireUser("/account/profile");
  await updateProfile(user.id, parsed.data);
  refresh();
  return { ok: true, data: undefined, message: "Đã lưu hồ sơ." };
}

export async function changePasswordAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return fail(INVALID_INPUT, { fieldErrors: fieldErrorsOf(parsed.error) });
  }

  const { user, session } = await requireSession("/account/password");
  const result = await changePassword(user.id, session.id, parsed.data);
  if (!result.ok) {
    return fail(INVALID_INPUT, {
      fieldErrors: { currentPassword: ["Mật khẩu hiện tại không đúng"] },
    });
  }

  const others = result.signedOutSessions;
  return {
    ok: true,
    data: undefined,
    message:
      others > 0
        ? `Đã đổi mật khẩu. ${others} thiết bị khác đã bị đăng xuất.`
        : "Đã đổi mật khẩu.",
  };
}
