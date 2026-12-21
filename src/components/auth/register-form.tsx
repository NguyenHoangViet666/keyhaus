"use client";

import { useActionState, useRef } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { registerAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/actions/types";

export function RegisterForm({ next }: { next: string }) {
  const [state, formAction] = useActionState<FormState, FormData>(
    registerAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state);
  const failure = state && !state.ok ? state : null;

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="flex flex-col gap-5"
    >
      {failure ? (
        <Alert tone="danger" tabIndex={-1}>
          {failure.error}
        </Alert>
      ) : null}
      <input type="hidden" name="next" value={next} />
      <Field label="Họ và tên" error={failure?.fieldErrors?.fullName} required>
        <Input
          name="fullName"
          autoComplete="name"
          maxLength={120}
          defaultValue={failure?.values?.fullName ?? ""}
        />
      </Field>
      <Field
        label="Email"
        hint="Dùng để đăng nhập và nhận thư xác nhận đơn hàng."
        error={failure?.fieldErrors?.email}
        required
      >
        <Input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={191}
          defaultValue={failure?.values?.email ?? ""}
        />
      </Field>
      <Field
        label="Mật khẩu"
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
      <SubmitButton size="lg" fullWidth loadingLabel="Đang tạo tài khoản">
        Tạo tài khoản
      </SubmitButton>
    </form>
  );
}
