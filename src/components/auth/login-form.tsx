"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { loginAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/actions/types";

export function LoginForm({ next }: { next: string }) {
  const [state, formAction] = useActionState<FormState, FormData>(
    loginAction,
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
      <Field label="Email" error={failure?.fieldErrors?.email} required>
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
      <Field label="Mật khẩu" error={failure?.fieldErrors?.password} required>
        <PasswordInput
          name="password"
          autoComplete="current-password"
          maxLength={200}
        />
      </Field>
      <div className="-mt-2 flex justify-end">
        <Link
          href="/forgot-password"
          className="inline-flex min-h-6 items-center text-sm font-medium text-ink underline underline-offset-4 hover:no-underline pointer-coarse:min-h-10"
        >
          Quên mật khẩu?
        </Link>
      </div>
      <SubmitButton size="lg" fullWidth loadingLabel="Đang đăng nhập">
        Đăng nhập
      </SubmitButton>
    </form>
  );
}
