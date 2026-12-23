"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import { Alert } from "@/components/ui/alert";
import { Button, type ButtonProps } from "@/components/ui/button";
import { mockPaymentAction } from "@/lib/actions/checkout";

/** Plays VNPay's answer for one open payment (PLAN 6.11). */
export function MockPaymentForm({ txnRef }: { txnRef: string }) {
  const [state, action] = useActionState(mockPaymentAction, null);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="ref" value={txnRef} />
      {state?.ok === false ? <Alert tone="danger">{state.error}</Alert> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <OutcomeButton outcome="success">Thanh toán thành công</OutcomeButton>
        <OutcomeButton outcome="failure" variant="secondary">
          Thất bại
        </OutcomeButton>
      </div>
    </form>
  );
}

function OutcomeButton({
  outcome,
  ...props
}: ButtonProps & { outcome: "success" | "failure" }) {
  const { pending, data } = useFormStatus();
  return (
    <Button
      type="submit"
      size="lg"
      name="outcome"
      value={outcome}
      disabled={pending}
      loading={pending && data.get("outcome") === outcome}
      {...props}
    />
  );
}
