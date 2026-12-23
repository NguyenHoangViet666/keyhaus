"use client";

import { useActionState, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Fieldset } from "@/components/ui/field";
import { Radio } from "@/components/ui/radio";
import { SubmitButton } from "@/components/ui/submit-button";
import { useToast } from "@/components/ui/toast";
import { cancelOrderAction } from "@/lib/actions/orders";
import type { FormState } from "@/lib/actions/types";
import { CUSTOMER_CANCEL_REASONS } from "@/lib/domain/order-status";

/** Offered while the shop has not confirmed the order (PLAN 6.5). */
export function CancelOrderButton({
  code,
  givesBack,
}: {
  code: string;
  /** What returns to the customer, e.g. "200 điểm". */
  givesBack: string | null;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(
    async (previous, formData) => {
      const result = await cancelOrderAction(previous, formData);
      if (result?.ok) {
        setOpen(false);
        toast({ tone: "success", title: result.message ?? "Đã hủy đơn." });
      }
      return result;
    },
    null,
  );
  const failure = state?.ok === false ? state : null;

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Hủy đơn
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Hủy đơn ${code}?`}
        description={
          givesBack
            ? `Đơn hủy rồi không mở lại được. Bạn nhận lại ${givesBack}.`
            : "Đơn hủy rồi không mở lại được."
        }
      >
        <form action={action} className="flex flex-col gap-5">
          <input type="hidden" name="code" value={code} />
          {failure && !failure.fieldErrors ? (
            <Alert tone="danger">{failure.error}</Alert>
          ) : null}
          <Fieldset legend="Lý do" error={failure?.fieldErrors?.reason}>
            {Object.entries(CUSTOMER_CANCEL_REASONS).map(([key, label]) => (
              <Radio key={key} name="reason" value={key} label={label} />
            ))}
          </Fieldset>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Giữ đơn
            </Button>
            <SubmitButton variant="danger" loadingLabel="Đang hủy đơn">
              Hủy đơn
            </SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
