import { z } from "zod";

import { QUESTION_STATUSES, REVIEW_STATUSES } from "@/lib/domain/enums";
import { ANSWER_MAX } from "@/lib/domain/questions";
import { REVIEW_REPLY_MAX } from "@/lib/domain/reviews";

import { blankToNull, formId, formText } from "./common";

export const reviewStatusSchema = z.object({
  id: formId,
  status: z.enum(REVIEW_STATUSES),
});

/** An empty reply takes the old one away. */
export const reviewReplySchema = z.object({
  id: formId,
  reply: blankToNull(formText("câu trả lời", REVIEW_REPLY_MAX)),
});

export const answerSchema = z.object({
  id: formId,
  answer: formText("câu trả lời", ANSWER_MAX),
});

/** Hidden or not: whether a shown one is public depends on its answer. */
export const questionStatusSchema = z.object({
  id: formId,
  status: z.enum(QUESTION_STATUSES).exclude(["pending"]),
});
