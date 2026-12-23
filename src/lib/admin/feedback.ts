import "server-only";

import { eq } from "drizzle-orm";

import { refreshRating } from "@/lib/after-sales/reviews";
import { audit, type AdminActor } from "@/lib/audit";
import { productQuestions, products, reviews, users } from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import { diffFields } from "@/lib/domain/audit";
import type { ReviewStatus } from "@/lib/domain/enums";
import { statusWhenShown } from "@/lib/domain/questions";
import { getEnv } from "@/lib/env";
import { questionAnsweredEmail } from "@/lib/mail/question-templates";
import { queueMail } from "@/lib/mail/transport";
import type { OrderEffects } from "@/lib/orders/effects";
import { ORDER_TX } from "@/lib/orders/locks";

import { Refusal } from "./refusal";

/** Reviews and questions (PLAN 6.9). */

async function lockReview(tx: Tx, id: number) {
  const [review] = await tx
    .select()
    .from(reviews)
    .where(eq(reviews.id, id))
    .for("update");
  if (!review) throw new Refusal("Đánh giá này không còn nữa.");
  return review;
}

/** Hidden reviews do not count for the rating of the product. */
export function setReviewStatus(
  actor: AdminActor,
  { id, status }: { id: number; status: ReviewStatus },
  now: Date,
): Promise<OrderEffects> {
  return withTransaction(async (tx) => {
    const review = await lockReview(tx, id);
    if (review.status !== status) {
      await tx
        .update(reviews)
        .set({ status, updatedAt: now })
        .where(eq(reviews.id, id));
      await refreshRating(tx, review.productId, now);
      await audit(
        tx,
        actor,
        {
          action: "review.status_change",
          entityType: "review",
          entityId: id,
          changes: { status: [review.status, status] },
        },
        now,
      );
    }
    return { productIds: [review.productId], mailIds: [] };
  }, ORDER_TX);
}

export function replyToReview(
  actor: AdminActor,
  { id, reply }: { id: number; reply: string | null },
  now: Date,
): Promise<OrderEffects> {
  return withTransaction(async (tx) => {
    const review = await lockReview(tx, id);
    const changes = diffFields(
      { adminReply: review.adminReply },
      { adminReply: reply },
    );
    if (Object.keys(changes).length > 0) {
      await tx
        .update(reviews)
        // Not `updated_at`: that says when the customer changed the review.
        .set({ adminReply: reply, updatedAt: review.updatedAt })
        .where(eq(reviews.id, id));
      await audit(
        tx,
        actor,
        { action: "review.reply", entityType: "review", entityId: id, changes },
        now,
      );
    }
    return { productIds: [review.productId], mailIds: [] };
  }, ORDER_TX);
}

async function lockQuestion(tx: Tx, id: number) {
  const [question] = await tx
    .select()
    .from(productQuestions)
    .where(eq(productQuestions.id, id))
    .for("update");
  if (!question) throw new Refusal("Câu hỏi này không còn nữa.");
  return question;
}

/**
 * The first answer makes the question public and mails the customer. Later
 * changes of the answer only change the page.
 */
export function answerQuestion(
  actor: AdminActor,
  { id, answer }: { id: number; answer: string },
  now: Date,
): Promise<OrderEffects> {
  return withTransaction(async (tx) => {
    const question = await lockQuestion(tx, id);
    if (question.status === "hidden") {
      throw new Refusal("Câu hỏi đang ẩn. Hiện lại rồi mới trả lời.");
    }
    const effects = { productIds: [question.productId], mailIds: [] };
    const next = { answer, status: statusWhenShown(answer) };
    const changes = diffFields(
      { answer: question.answer, status: question.status },
      next,
    );
    if (Object.keys(changes).length === 0) return effects;
    await tx
      .update(productQuestions)
      .set({
        ...next,
        answeredBy: actor.id,
        answeredAt: question.answeredAt ?? now,
        updatedAt: now,
      })
      .where(eq(productQuestions.id, id));
    await audit(
      tx,
      actor,
      {
        action: "question.answer",
        entityType: "product_question",
        entityId: id,
        changes,
      },
      now,
    );
    if (question.answer !== null) return effects;

    const [about] = await tx
      .select({
        email: users.email,
        fullName: users.fullName,
        productName: products.name,
        slug: products.slug,
        status: products.status,
      })
      .from(productQuestions)
      .innerJoin(users, eq(users.id, productQuestions.userId))
      .innerJoin(products, eq(products.id, productQuestions.productId))
      .where(eq(productQuestions.id, id));
    if (!about) throw new Error(`question ${id} lost its customer or product`);
    const mail = questionAnsweredEmail({
      customerName: about.fullName,
      productName: about.productName,
      question: question.question,
      answer,
      productUrl:
        about.status === "active"
          ? new URL(`/p/${about.slug}#hoi-dap`, getEnv().APP_URL).href
          : null,
    });
    return {
      ...effects,
      mailIds: [await queueMail({ to: about.email, ...mail }, tx)],
    };
  }, ORDER_TX);
}

export function setQuestionShown(
  actor: AdminActor,
  { id, shown }: { id: number; shown: boolean },
  now: Date,
): Promise<OrderEffects> {
  return withTransaction(async (tx) => {
    const question = await lockQuestion(tx, id);
    const isShown = question.status !== "hidden";
    if (isShown !== shown) {
      const status = shown ? statusWhenShown(question.answer) : "hidden";
      await tx
        .update(productQuestions)
        .set({ status, updatedAt: now })
        .where(eq(productQuestions.id, id));
      await audit(
        tx,
        actor,
        {
          action: "question.status_change",
          entityType: "product_question",
          entityId: id,
          changes: { status: [question.status, status] },
        },
        now,
      );
    }
    return { productIds: [question.productId], mailIds: [] };
  }, ORDER_TX);
}
