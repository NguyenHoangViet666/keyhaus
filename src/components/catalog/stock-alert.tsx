"use client";

import { Bell } from "lucide-react";
import { Suspense, use, useActionState, useRef, useState } from "react";

import { FormSkeleton } from "@/components/forms/form-skeleton";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { subscribeStockAction } from "@/lib/actions/shop";
import type { FormState } from "@/lib/actions/types";
import type { ProductViewer } from "@/lib/data/viewer";

/**
 * Main button of a sold-out variant: "Báo khi có hàng" (PLAN 8.1) and the
 * email form behind it. Signed-in customers find their email filled in.
 */
export function StockAlert({
  variantId,
  variantName,
  productName,
  viewer,
}: {
  variantId: number;
  variantName: string;
  productName: string;
  viewer: Promise<ProductViewer>;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button
        size="lg"
        fullWidth
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        leadingIcon={<Bell aria-hidden />}
      >
        Báo khi có hàng
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Báo khi có hàng"
        description={`${productName}, ${variantName}`}
      >
        <Suspense fallback={<FormSkeleton fields={1} />}>
          <AlertForm variantId={variantId} viewer={viewer} onDone={close} />
        </Suspense>
      </Dialog>
    </>
  );
}

function AlertForm({
  variantId,
  viewer,
  onDone,
}: {
  variantId: number;
  viewer: Promise<ProductViewer>;
  onDone: () => void;
}) {
  const { email } = use(viewer);
  const [state, formAction] = useActionState<FormState, FormData>(
    subscribeStockAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state);
  const failure = state && !state.ok ? state : null;

  if (state?.ok) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="ok">{state.message}</Alert>
        <Button variant="secondary" className="self-end" onClick={onDone}>
          Đóng
        </Button>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="flex flex-col gap-5"
    >
      {failure && !failure.fieldErrors?.email ? (
        <Alert tone="danger" tabIndex={-1}>
          {failure.error}
        </Alert>
      ) : null}
      <input type="hidden" name="variantId" value={variantId} />
      <Field
        label="Email nhận tin"
        hint="Chỉ gửi một email khi biến thể này có hàng lại."
        error={failure?.fieldErrors?.email}
        required
      >
        <Input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={191}
          defaultValue={failure?.values?.email ?? email}
        />
      </Field>
      <SubmitButton loadingLabel="Đang gửi">Nhận email</SubmitButton>
    </form>
  );
}
