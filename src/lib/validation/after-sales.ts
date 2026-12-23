import { z } from "zod";

import { RETURN_REASONS } from "@/lib/domain/enums";
import { RETURN_CODE_PATTERN } from "@/lib/domain/order-code";
import { QUESTION_MAX } from "@/lib/domain/questions";
import { RETURN_NOTE_MAX } from "@/lib/domain/returns";
import { REVIEW_BODY_MAX, REVIEW_TITLE_MAX } from "@/lib/domain/reviews";

import { formNumber, lineSchema, optionalNoteSchema } from "./common";
import { orderCodeSchema } from "./orders";
import { idSchema } from "./shop";

/**
 * Reviews, questions and return requests (PLAN 6.9). All text is plain text:
 * it is stored as typed and escaped wherever it is shown.
 */

const formId = formNumber.pipe(idSchema);

export const reviewSchema = z.object({
  productId: formId,
  rating: z
    .string({ error: "Chọn số sao từ 1 đến 5" })
    .regex(/^[1-5]$/, "Chọn số sao từ 1 đến 5")
    .transform(Number),
  title: lineSchema(
    "Nhập tiêu đề",
    REVIEW_TITLE_MAX,
    `Tiêu đề tối đa ${REVIEW_TITLE_MAX} ký tự`,
  ),
  body: z
    .string({ error: "Viết vài câu về sản phẩm" })
    .transform((value) => value.replace(/\r\n/g, "\n").trim())
    .pipe(
      z
        .string()
        .min(1, "Viết vài câu về sản phẩm")
        .max(REVIEW_BODY_MAX, `Đánh giá tối đa ${REVIEW_BODY_MAX} ký tự`),
    ),
});
export type ReviewInput = z.infer<typeof reviewSchema>;

export const questionSchema = z.object({
  productId: formId,
  question: lineSchema(
    "Nhập câu hỏi",
    QUESTION_MAX,
    `Câu hỏi tối đa ${QUESTION_MAX} ký tự`,
  ),
});
export type QuestionInput = z.infer<typeof questionSchema>;

/** A cart holds 50 variants and a flash sale can split each of them. */
const MAX_RETURN_LINES = 100;

export const returnRequestSchema = z.object({
  code: orderCodeSchema,
  items: z
    .array(
      z.object({
        orderItemId: formId,
        quantity: formNumber.pipe(z.number().int().max(1000)),
      }),
    )
    .max(MAX_RETURN_LINES),
  reason: z.enum(RETURN_REASONS, { error: "Chọn lý do đổi trả" }),
  note: optionalNoteSchema(
    RETURN_NOTE_MAX,
    `Ghi chú tối đa ${RETURN_NOTE_MAX} ký tự`,
  ),
});
export type ReturnRequestInput = z.infer<typeof returnRequestSchema>;

export const returnCodeSchema = z.string().regex(RETURN_CODE_PATTERN);
