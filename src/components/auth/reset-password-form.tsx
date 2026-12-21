"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { resetPasswordAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/actions/types";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction] = useActionState<FormState, FormData>(
    resetPasswordAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state);
  const failure = state && !state.ok ? state : null;
  const linkProblem = failure && !failure.fieldErrors;

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="flex flex-col gap-5"
    >
      {failure ? (
        <Alert tone="danger" tabIndex={-1}>
          <p>{failure.error}</p>
          {linkProblem ? (
            <p className="mt-1">
              <Link
                href="/forgot-password"
                className="font-medium underline underline-offset-4"
              >
                Gửi lại liên kết
              </Link>
            </p>
          ) : null}
        </Alert>
      ) : null}
      <input type="hidden" name="token" value={token} />
      <Field
        label="Mật khẩu mới"
        hint="Ít nhất 8 ký tự, có cả chữ và số."
        error={failure?.fieldErrors?.password}
        required
      >
        <PasswordInput
          name="password"
          autoComplete="new-password"
          maxLength={72}
        />
      </Field>
      <SubmitButton size="lg" fullWidth loadingLabel="Đang lưu mật khẩu">
        Đặt mật khẩu mới
      </SubmitButton>
    </form>
  );
}
