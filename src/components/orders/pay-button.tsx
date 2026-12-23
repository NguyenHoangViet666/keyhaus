"use client";

import { useActionState } from "react";

import { Alert } from "@/components/ui/alert";
import type { ButtonSize } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { retryPaymentAction } from "@/lib/actions/checkout";

/** "Thanh toán lại" while an order waits for its money (PLAN 6.11). */
export function PayButton({
  code,
  label,
  size = "md",
}: {
  code: string;
  label: string;
  size?: ButtonSize;
}) {
  const [state, action] = useActionState(retryPaymentAction, null);
  return (
    <form action={action} className="flex flex-col items-start gap-3">
      <input type="hidden" name="code" value={code} />
      {state?.ok === false ? <Alert tone="danger">{state.error}</Alert> : null}
      <SubmitButton size={size} loadingLabel="Đang mở trang thanh toán">
        {label}
      </SubmitButton>
    </form>
  );
}
