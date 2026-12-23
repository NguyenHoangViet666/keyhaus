"use client";

import { usePathname } from "next/navigation";
import { useActionState, useRef, useState } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RatingInput } from "@/components/ui/rating-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { saveReviewAction } from "@/lib/actions/after-sales";
import type { FormState } from "@/lib/actions/types";
import type { OwnReviewDTO } from "@/lib/data/after-sales-types";
import {
  REVIEW_BODY_MAX,
  REVIEW_EDIT_DAYS,
  REVIEW_TITLE_MAX,
} from "@/lib/domain/reviews";

type Product = { id: number; name: string };

/** "Viết đánh giá", or "Sửa đánh giá" once there is one, and its form. */
export function ReviewButton({
  product,
  review,
}: {
  product: Product;
  review: OwnReviewDTO | null;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const label = review ? "Sửa đánh giá" : "Viết đánh giá";
  return (
    <>
      <Button
        variant="secondary"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {label}
        <span className="sr-only"> {product.name}</span>
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={label}
        description={product.name}
      >
        <ReviewForm
          productId={product.id}
          review={review}
          onCancel={close}
          onSaved={(message) => {
            close();
            toast({ tone: "success", title: message });
          }}
        />
      </Dialog>
    </>
  );
}

function ReviewForm({
  productId,
  review,
  onCancel,
  onSaved,
}: {
  productId: number;
  review: OwnReviewDTO | null;
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const path = usePathname();
  const [state, formAction] = useActionState<FormState, FormData>(
    async (previous, formData) => {
      const result = await saveReviewAction(previous, formData);
      if (result?.ok) onSaved(result.message ?? "");
      return result;
    },
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(formRef, state);
  const failure = state?.ok === false ? state : null;
  const errors = failure?.fieldErrors;
  const values = failure?.values;
  const rating = values?.rating ?? String(review?.rating ?? "");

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
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="path" value={path} />
      <RatingInput
        // React empties the form after an action; the stars only take their
        // new starting value when they are mounted again.
        key={rating}
        name="rating"
        defaultValue={Number(rating)}
        error={errors?.rating}
      />
      <Field label="Tiêu đề" error={errors?.title} required>
        <Input
          name="title"
          maxLength={REVIEW_TITLE_MAX}
          autoComplete="off"
          defaultValue={values?.title ?? review?.title ?? ""}
        />
      </Field>
      <Field
        label="Nhận xét"
        hint={`Tên bạn hiện rút gọn, ví dụ “Trang N.”. Sửa được trong ${REVIEW_EDIT_DAYS} ngày kể từ lúc đăng.`}
        error={errors?.body}
        required
      >
        <Textarea
          name="body"
          rows={5}
          maxLength={REVIEW_BODY_MAX}
          defaultValue={values?.body ?? review?.body ?? ""}
        />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel}>
          Bỏ qua
        </Button>
        <SubmitButton loadingLabel="Đang lưu đánh giá">
          {review ? "Lưu đánh giá" : "Đăng đánh giá"}
        </SubmitButton>
      </div>
    </form>
  );
}
