"use client";

import { useActionState, useRef } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateProfileAction } from "@/lib/actions/account";
import type { FormState } from "@/lib/actions/types";

export type ProfileFormValues = {
  email: string;
  fullName: string;
  phone: string | null;
};

export function ProfileForm({ profile }: { profile: ProfileFormValues }) {
  const [state, formAction] = useActionState<FormState, FormData>(
    updateProfileAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state);
  const failure = state && !state.ok ? state : null;
  const saved = state && state.ok ? state : null;

  return (
    <form
      ref={formRef}
      // Saved values come back from the server: remount so the fields show them.
      key={`${profile.fullName}|${profile.phone ?? ""}`}
      action={formAction}
      noValidate
      className="flex max-w-xl flex-col gap-5"
    >
      {failure ? (
        <Alert tone="danger" tabIndex={-1}>
          {failure.error}
        </Alert>
      ) : null}
      {saved ? <Alert tone="ok">{saved.message}</Alert> : null}
      <div className="flex flex-col gap-1.5">
        <p className="text-sm leading-5 font-medium text-ink">
          Email đăng nhập
        </p>
        <p className="font-mono text-sm leading-10 text-ink">{profile.email}</p>
        <p className="text-xs leading-5 text-ink-2">
          Email là tên đăng nhập nên không đổi ở đây.
        </p>
      </div>
      <Field label="Họ và tên" error={failure?.fieldErrors?.fullName} required>
        <Input
          name="fullName"
          autoComplete="name"
          maxLength={120}
          defaultValue={failure?.values?.fullName ?? profile.fullName}
        />
      </Field>
      <Field
        label="Số điện thoại"
        hint="Không bắt buộc. Ví dụ 0912 345 678."
        error={failure?.fieldErrors?.phone}
      >
        <Input
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={20}
          defaultValue={failure?.values?.phone ?? profile.phone ?? ""}
        />
      </Field>
      <div>
        <SubmitButton loadingLabel="Đang lưu">Lưu hồ sơ</SubmitButton>
      </div>
    </form>
  );
}
