"use client";

import Image from "next/image";
import { useActionState, useRef } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Field, Fieldset } from "@/components/ui/field";
import { QuantityInput } from "@/components/ui/quantity-input";
import { Radio } from "@/components/ui/radio";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { requestReturnAction } from "@/lib/actions/after-sales";
import type { FormState } from "@/lib/actions/types";
import type { OrderItemDTO } from "@/lib/data/order-types";
import { RETURN_REASONS } from "@/lib/domain/enums";
import { formatVnd } from "@/lib/domain/money";
import { RETURN_NOTE_MAX, RETURN_REASON_LABELS } from "@/lib/domain/returns";

export type ReturnFormLine = {
  item: Pick<
    OrderItemDTO,
    | "id"
    | "productName"
    | "variantName"
    | "image"
    | "unitPrice"
    | "flashSale"
    | "quantity"
  >;
  remaining: number;
};

/**
 * Lines and units, reason, note (PLAN 6.9). The reasons are plain radios
 * React does not control, so one picked before hydration is sent like any
 * other.
 */
export function ReturnForm({
  code,
  lines,
}: {
  code: string;
  lines: ReturnFormLine[];
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    requestReturnAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state);
  const failure = state?.ok === false ? state : null;
  // Only one thing to return: no need to ask how many.
  const units = lines.reduce((sum, line) => sum + line.remaining, 0);

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="flex max-w-3xl flex-col gap-8"
    >
      {failure ? (
        <Alert tone="danger" tabIndex={-1}>
          {failure.error}
        </Alert>
      ) : null}
      <input type="hidden" name="code" value={code} />
      <Fieldset legend="Số lượng cần trả" className="gap-0">
        <ul className="mt-1 border-t border-ink">
          {lines.map(({ item, remaining }) => (
            <li
              key={item.id}
              className="flex gap-4 border-b border-rule py-4 text-sm leading-5"
            >
              <span className="relative block size-16 shrink-0 border border-rule bg-photo">
                {item.image ? (
                  <Image
                    src={item.image.url}
                    alt=""
                    fill
                    sizes="64px"
                    className="object-contain"
                  />
                ) : null}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="font-semibold break-words">
                    {item.productName}
                  </p>
                  <p className="break-words text-ink-2">{item.variantName}</p>
                  <p className="font-mono text-xs text-ink-2 tabular">
                    {item.quantity} × {formatVnd(item.unitPrice)}
                  </p>
                  {item.flashSale ? (
                    <Badge tone="signal" className="self-start">
                      Flash sale
                    </Badge>
                  ) : null}
                </div>
                {remaining > 0 ? (
                  <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
                    <QuantityInput
                      name={`qty-${item.id}`}
                      defaultValue={units === 1 ? 1 : 0}
                      min={0}
                      max={remaining}
                      label={`Số lượng trả ${item.productName}, ${item.variantName}`}
                    />
                    <span className="text-xs text-ink-2">
                      Tối đa {remaining}
                    </span>
                  </div>
                ) : (
                  <p className="shrink-0 text-ink-2">Đã yêu cầu hết</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Fieldset>
      <Fieldset legend="Lý do" error={failure?.fieldErrors?.reason}>
        {RETURN_REASONS.map((reason) => (
          <Radio
            key={reason}
            name="reason"
            value={reason}
            label={RETURN_REASON_LABELS[reason]}
            defaultChecked={failure?.values?.reason === reason}
          />
        ))}
      </Fieldset>
      <Field
        label="Ghi chú"
        hint="Hàng lỗi ở đâu, khác mô tả chỗ nào: ghi rõ để shop duyệt nhanh hơn."
        error={failure?.fieldErrors?.note}
      >
        <Textarea
          name="note"
          rows={4}
          maxLength={RETURN_NOTE_MAX}
          defaultValue={failure?.values?.note ?? ""}
        />
      </Field>
      <div className="flex flex-col items-start gap-3 border-t border-rule pt-6">
        <p className="max-w-prose text-sm leading-6 text-ink-2">
          Gửi xong bạn cứ giữ hàng, chờ shop duyệt rồi mới gửi về. Khi hoàn
          tiền, điểm đã tích từ đơn này bị thu hồi theo tỷ lệ số tiền hoàn.
        </p>
        <SubmitButton loadingLabel="Đang gửi yêu cầu">Gửi yêu cầu</SubmitButton>
      </div>
    </form>
  );
}
