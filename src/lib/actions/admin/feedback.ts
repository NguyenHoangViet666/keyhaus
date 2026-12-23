"use server";

import type { ActionResult, FormState } from "@/lib/actions/types";
import { adminAction, formObject } from "@/lib/admin/action";
import {
  answerQuestion,
  replyToReview,
  setQuestionShown,
  setReviewStatus,
} from "@/lib/admin/feedback";
import { STAFF_ROLES } from "@/lib/auth/types";
import { publishFromAction } from "@/lib/orders/publish";
import {
  answerSchema,
  questionStatusSchema,
  reviewReplySchema,
  reviewStatusSchema,
} from "@/lib/validation/admin/feedback";

/** Reviews and questions: staff and admin (PLAN 7.5). */

export async function setReviewStatusAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: STAFF_ROLES,
      path: "/admin/reviews",
      schema: reviewStatusSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      publishFromAction(await setReviewStatus(actor, input, new Date()));
      return {
        data: undefined,
        message:
          input.status === "hidden"
            ? "Đã ẩn đánh giá. Điểm sản phẩm tính lại rồi."
            : "Đánh giá hiện lại rồi.",
      };
    },
  );
}

export async function replyReviewAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: STAFF_ROLES,
      path: "/admin/reviews",
      schema: reviewReplySchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      publishFromAction(await replyToReview(actor, input, new Date()));
      return {
        data: undefined,
        message: input.reply ? "Đã lưu câu trả lời." : "Đã bỏ câu trả lời.",
      };
    },
  );
}

export async function answerQuestionAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: STAFF_ROLES,
      path: "/admin/questions",
      schema: answerSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const effects = await answerQuestion(actor, input, new Date());
      publishFromAction(effects);
      return {
        data: undefined,
        message:
          effects.mailIds.length > 0
            ? "Đã trả lời và gửi email cho khách."
            : "Đã lưu câu trả lời.",
      };
    },
  );
}

export async function setQuestionStatusAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: STAFF_ROLES,
      path: "/admin/questions",
      schema: questionStatusSchema,
      input: formObject(formData),
    },
    async ({ id, status }, actor) => {
      const shown = status !== "hidden";
      publishFromAction(
        await setQuestionShown(actor, { id, shown }, new Date()),
      );
      return {
        data: undefined,
        message: shown ? "Câu hỏi hiện lại rồi." : "Đã ẩn câu hỏi.",
      };
    },
  );
}
