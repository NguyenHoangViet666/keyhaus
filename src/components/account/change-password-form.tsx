"use client";

import { useActionState, useRef } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { changePasswordAction } from "@/lib/actions/account";
import type { FormState } from "@/lib/actions/types";

export function ChangePasswordForm() {
  const [state, formAction] = useActionState<FormState, FormData>(
    changePasswordAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state);
  const failure = state && !state.ok ? state : null;
  const done = state && state.ok ? state : null;

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="flex max-w-xl flex-col gap-5"
    >
      {failure ? (
        <Alert tone="danger" tabIndex={-1}>
          {failure.error}
        </Alert>
      ) : null}
      {done ? <Alert tone="ok">{done.message}</Alert> : null}
      <Field
        label="Mật khẩu hiện tại"
        error={failure?.fieldErrors?.currentPassword}
        required
      >
        <PasswordInput
          name="currentPassword"
          autoComplete="current-password"
          maxLength={200}
        />
      </Field>
      <Field
        label="Mật khẩu mới"
        hint="Ít nhất 8 ký tự, có cả chữ và số, khác mật khẩu hiện tại."
        error={failure?.fieldErrors?.newPassword}
        required
      >
        <PasswordInput
          name="newPassword"
          autoComplete="new-password"
          maxLength={72}
        />
      </Field>
      <div>
        <SubmitButton loadingLabel="Đang đổi mật khẩu">
          Đổi mật khẩu
        </SubmitButton>
      </div>
    </form>
  );
}
