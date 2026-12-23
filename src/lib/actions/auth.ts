"use server";

import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/auth/safe-redirect";
import {
  authenticate,
  registerUser,
  requestPasswordReset,
  resetPasswordWithToken,
} from "@/lib/auth/service";
import { deleteSessionByToken } from "@/lib/auth/session";
import {
  clearSessionCookie,
  currentRequestMeta,
  readSessionToken,
  setSessionCookie,
} from "@/lib/auth/session-cookie";
import {
  clearCartCookie,
  clearCouponCookie,
  readCartToken,
} from "@/lib/cart/cookies";
import { mergeGuestCart } from "@/lib/cart/service";
import { clearCheckoutChoice } from "@/lib/checkout/cookies";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";
import { fieldErrorsOf } from "@/lib/validation/common";

import { fail, INVALID_INPUT, type FormState } from "./types";

/**
 * Sign-up, sign-in, sign-out and password reset (PLAN 7, 8.3).
 * Shape of every action: zod -> rules (src/lib/auth/service.ts) -> cookie ->
 * redirect. None of them needs a signed-in user, and none touches cached
 * data, so there is no cache tag to update: setting or deleting the cookie
 * already makes Next.js re-render the page and its layouts.
 */

const text = (formData: FormData, name: string, max = 191) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
};

const entries = (formData: FormData) => Object.fromEntries(formData);

const EXPIRED_LINK =
  "Liên kết đặt lại mật khẩu đã hết hạn hoặc đã được dùng. Gửi yêu cầu mới để nhận liên kết khác.";

/** Ends the session this browser had before signing in again (no fixation). */
async function dropPreviousSession(): Promise<void> {
  const previous = await readSessionToken();
  if (previous) await deleteSessionByToken(previous);
}

/**
 * Moves what the visitor put in the cart into their account (PLAN 6.10).
 * Signing in matters more than the cart: if this fails, the guest cart and its
 * cookie stay as they are and the next sign-in tries again.
 */
async function adoptGuestCart(userId: number): Promise<void> {
  const guestToken = await readCartToken();
  if (!guestToken) return;
  try {
    await mergeGuestCart(guestToken, userId, new Date());
    await clearCartCookie();
  } catch (error) {
    console.error(`Merging a guest cart into user ${userId} failed`, error);
  }
}

export async function registerAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    fullName: text(formData, "fullName", 120),
    email: text(formData, "email"),
  };
  const parsed = registerSchema.safeParse(entries(formData));
  if (!parsed.success) {
    return fail(INVALID_INPUT, {
      fieldErrors: fieldErrorsOf(parsed.error),
      values,
    });
  }

  const result = await registerUser(parsed.data, await currentRequestMeta());
  if (!result.ok) {
    return fail("Email này đã có tài khoản.", {
      fieldErrors: {
        email: [
          "Email này đã có tài khoản. Đăng nhập, hoặc lấy lại mật khẩu nếu bạn quên.",
        ],
      },
      values,
    });
  }

  await dropPreviousSession();
  await setSessionCookie(result.token);
  await adoptGuestCart(result.user.id);
  redirect(safeNextPath(parsed.data.next));
}

export async function loginAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = { email: text(formData, "email") };
  const parsed = loginSchema.safeParse(entries(formData));
  if (!parsed.success) {
    return fail(INVALID_INPUT, {
      fieldErrors: fieldErrorsOf(parsed.error),
      values,
    });
  }

  const result = await authenticate(parsed.data, await currentRequestMeta());
  if (!result.ok) {
    switch (result.reason) {
      case "rate_limited":
        return fail(
          `Bạn đã nhập sai nhiều lần. Thử lại sau ${result.retryAfterMinutes} phút, hoặc đặt lại mật khẩu.`,
          { values },
        );
      case "locked":
        return fail(
          "Tài khoản này đang bị khoá. Liên hệ KeyHaus để được mở lại.",
          { values },
        );
      case "invalid_credentials":
        return fail("Email hoặc mật khẩu không đúng.", { values });
    }
  }

  await dropPreviousSession();
  await setSessionCookie(result.token);
  await adoptGuestCart(result.user.id);
  redirect(safeNextPath(parsed.data.next));
}

export async function logoutAction(): Promise<void> {
  const token = await readSessionToken();
  if (token) await deleteSessionByToken(token);
  await clearSessionCookie();
  // The next person on this computer starts without the previous coupon,
  // address and points.
  await clearCouponCookie();
  await clearCheckoutChoice();
  redirect("/");
}

export async function forgotPasswordAction(
  _previous: FormState<{ email: string }>,
  formData: FormData,
): Promise<FormState<{ email: string }>> {
  const values = { email: text(formData, "email") };
  const parsed = forgotPasswordSchema.safeParse(entries(formData));
  if (!parsed.success) {
    return fail(INVALID_INPUT, {
      fieldErrors: fieldErrorsOf(parsed.error),
      values,
    });
  }

  // Same answer whether or not the email has an account (PLAN 7.1).
  await requestPasswordReset(parsed.data.email);
  return {
    ok: true,
    data: { email: parsed.data.email },
    message: `Nếu ${parsed.data.email} có tài khoản KeyHaus, thư đặt lại mật khẩu đã được gửi tới đó. Liên kết dùng được trong 30 phút.`,
  };
}

export async function resetPasswordAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse(entries(formData));
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    if (fieldErrors.token) return fail(EXPIRED_LINK);
    return fail(INVALID_INPUT, { fieldErrors });
  }

  const result = await resetPasswordWithToken(
    parsed.data.token,
    parsed.data.password,
  );
  if (!result.ok) return fail(EXPIRED_LINK);

  // Every session of the account is gone, including this browser's.
  await clearSessionCookie();
  redirect("/login?reset=1");
}
