"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { forgotPasswordAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/actions/types";

// Inlined at build time: the hint never ships in a production bundle's UI.
const SHOW_DEV_MAILBOX = process.env.NODE_ENV !== "production";

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState<
    FormState<{ email: string }>,
    FormData
  >(forgotPasswordAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state);
  const failure = state && !state.ok ? state : null;
  const sent = state && state.ok ? state : null;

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
      {sent ? (
        <Alert tone="ok" title="Đã nhận yêu cầu">
          <p>{sent.message}</p>
          <p className="mt-1 text-ink-2">
            Không thấy thư? Xem cả mục Thư rác, hoặc gửi lại sau vài phút.
          </p>
          {SHOW_DEV_MAILBOX ? (
            <p className="mt-1">
              Đang chạy bản dev: thư nằm ở{" "}
              <Link
                href="/dev/mailbox"
                className="font-medium underline underline-offset-4"
              >
                hộp thư dev
              </Link>
              .
            </p>
          ) : null}
        </Alert>
      ) : null}
      <Field
        label="Email đã đăng ký"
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
          defaultValue={failure?.values?.email ?? sent?.data.email ?? ""}
        />
      </Field>
      <SubmitButton size="lg" fullWidth loadingLabel="Đang gửi">
        {sent ? "Gửi lại liên kết" : "Gửi liên kết đặt lại"}
      </SubmitButton>
    </form>
  );
}
