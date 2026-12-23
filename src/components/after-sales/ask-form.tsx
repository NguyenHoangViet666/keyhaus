"use client";

import { usePathname } from "next/navigation";
import { useActionState, useRef } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { askQuestionAction } from "@/lib/actions/after-sales";
import type { FormState } from "@/lib/actions/types";
import { QUESTION_MAX, QUESTIONS_PER_DAY } from "@/lib/domain/questions";

/** "Đặt câu hỏi" on the product page, for signed-in customers (PLAN 6.9). */
export function AskForm({ productId }: { productId: number }) {
  const path = usePathname();
  const [state, formAction] = useActionState<FormState, FormData>(
    askQuestionAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state);
  const failure = state?.ok === false ? state : null;

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="flex flex-col gap-4"
    >
      {failure && !failure.fieldErrors?.question ? (
        <Alert tone="danger" tabIndex={-1}>
          {failure.error}
        </Alert>
      ) : null}
      {state?.ok ? <Alert tone="ok">{state.message}</Alert> : null}
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="path" value={path} />
      <Field
        label="Đặt câu hỏi"
        hint={`Câu hỏi hiện ở đây sau khi shop trả lời. Mỗi ngày gửi tối đa ${QUESTIONS_PER_DAY} câu.`}
        error={failure?.fieldErrors?.question}
      >
        <Textarea
          name="question"
          rows={3}
          maxLength={QUESTION_MAX}
          defaultValue={failure?.values?.question ?? ""}
        />
      </Field>
      <SubmitButton
        variant="secondary"
        loadingLabel="Đang gửi câu hỏi"
        className="self-start"
      >
        Gửi câu hỏi
      </SubmitButton>
    </form>
  );
}
