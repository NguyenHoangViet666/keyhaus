import type { QuestionStatus } from "./enums";

/** Question rules (PLAN 6.9, 7.3). Pure. */

/** Per customer and calendar day in Vietnam, over all products. */
export const QUESTIONS_PER_DAY = 5;

/** `product_questions.question` holds 500 characters. */
export const QUESTION_MAX = 500;

/** `product_questions.answer` is TEXT, capped by us. */
export const ANSWER_MAX = 2000;

export const QUESTION_STATUS_LABELS: Record<QuestionStatus, string> = {
  pending: "Chờ trả lời",
  published: "Đang hiện",
  hidden: "Đã ẩn",
};

/** A question is public only with an answer (PLAN 6.9). */
export const statusWhenShown = (answer: string | null): QuestionStatus =>
  answer === null ? "pending" : "published";
