"use server";

import { refresh, updateTag } from "next/cache";
import { notFound, redirect } from "next/navigation";

import { askQuestion } from "@/lib/after-sales/questions";
import { requestReturn } from "@/lib/after-sales/returns";
import { saveReview } from "@/lib/after-sales/reviews";
import { requireUser } from "@/lib/auth/dal";
import { safeNextPath } from "@/lib/auth/safe-redirect";
import { productTag } from "@/lib/data/cache-tags";
import { QUESTION_MAX, QUESTIONS_PER_DAY } from "@/lib/domain/questions";
import {
  REVIEW_BODY_MAX,
  REVIEW_EDIT_DAYS,
  REVIEW_TITLE_MAX,
} from "@/lib/domain/reviews";
import { RETURN_NOTE_MAX } from "@/lib/domain/returns";
import { publishFromAction } from "@/lib/orders/publish";
import {
  questionSchema,
  returnRequestSchema,
  reviewSchema,
} from "@/lib/validation/after-sales";
import { fieldErrorsOf } from "@/lib/validation/common";

import { fail, INVALID_INPUT, type FormState } from "./types";

/** Reviews, questions and return requests of customers (PLAN 6.9). */

const textOf = (formData: FormData, name: string): string | undefined => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

const REVIEW_REFUSED = {
  not_received: "Chỉ người đã nhận hàng mới viết được đánh giá.",
  too_old: `Đánh giá gửi quá ${REVIEW_EDIT_DAYS} ngày nên không sửa được nữa.`,
} as const;

/** Writes the review of a product, or changes the one already there. */
export async function saveReviewAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const rating = textOf(formData, "rating");
  const title = textOf(formData, "title");
  const body = textOf(formData, "body");
  // A little longer than allowed: the message is about what was typed.
  const values = {
    rating: rating?.slice(0, 1) ?? "",
    title: title?.slice(0, REVIEW_TITLE_MAX * 2) ?? "",
    body: body?.slice(0, REVIEW_BODY_MAX * 2) ?? "",
  };
  const parsed = reviewSchema.safeParse({
    productId: textOf(formData, "productId"),
    rating,
    title,
    body,
  });
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    return fromProductForm(fieldErrors, values);
  }

  const user = await requireUser(
    safeNextPath(formData.get("path"), "/account/orders"),
  );
  const result = await saveReview(user.id, parsed.data, new Date());
  if (!result.ok) return fail(REVIEW_REFUSED[result.reason], { values });
  // The rating is part of every cached list and page with this product.
  updateTag(productTag(parsed.data.productId));
  return {
    ok: true,
    data: undefined,
    message: result.created ? "Đã đăng đánh giá." : "Đã lưu đánh giá.",
  };
}

/** The hidden product id has no field to put a message next to. */
const fromProductForm = (
  fieldErrors: Record<string, string[]>,
  values: Record<string, string>,
) =>
  fail(fieldErrors.productId ? "Sản phẩm không hợp lệ." : INVALID_INPUT, {
    fieldErrors,
    values,
  });

const QUESTION_REFUSED = {
  not_found: "Sản phẩm này không còn bán.",
  too_many: `Mỗi ngày gửi được tối đa ${QUESTIONS_PER_DAY} câu hỏi. Bạn hỏi tiếp từ ngày mai.`,
} as const;

export async function askQuestionAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const question = textOf(formData, "question");
  const values = { question: question?.slice(0, QUESTION_MAX * 2) ?? "" };
  const parsed = questionSchema.safeParse({
    productId: textOf(formData, "productId"),
    question,
  });
  if (!parsed.success) {
    return fromProductForm(fieldErrorsOf(parsed.error), values);
  }

  const user = await requireUser(safeNextPath(formData.get("path"), "/"));
  const result = await askQuestion(user.id, parsed.data, new Date());
  if (!result.ok) return fail(QUESTION_REFUSED[result.reason], { values });
  // Nothing public changes before the shop answers: no tag to update, only
  // the customer's own list of waiting questions.
  refresh();
  return {
    ok: true,
    data: undefined,
    message: "Đã gửi câu hỏi. Shop trả lời xong sẽ gửi email cho bạn.",
  };
}

/** `qty-<order item id>`: units of that line to return. */
const QUANTITY_FIELD = /^qty-(\d{1,15})$/;

export async function requestReturnAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const reason = textOf(formData, "reason");
  const note = textOf(formData, "note");
  const values = {
    reason: reason?.slice(0, 40) ?? "",
    note: note?.slice(0, RETURN_NOTE_MAX * 2) ?? "",
  };
  const items = [...formData.keys()].flatMap((name) => {
    const orderItemId = QUANTITY_FIELD.exec(name)?.[1];
    return orderItemId
      ? [{ orderItemId, quantity: textOf(formData, name) }]
      : [];
  });
  const parsed = returnRequestSchema.safeParse({
    code: textOf(formData, "code"),
    items,
    reason,
    note,
  });
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    const known = fieldErrors.reason ?? fieldErrors.note;
    return fail(known ? INVALID_INPUT : "Số lượng cần trả chưa hợp lệ.", {
      fieldErrors,
      values,
    });
  }

  const { code } = parsed.data;
  const user = await requireUser(`/account/orders/${code}/return`);
  const result = await requestReturn(user.id, parsed.data, new Date());
  if (!result.ok) {
    if (result.reason === "not_found") notFound();
    return fail(result.message, { values });
  }
  publishFromAction(result.effects);
  // The order page kept for the back button has to show the request.
  refresh();
  redirect(`/account/returns?sent=${result.code}`);
}
