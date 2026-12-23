import "server-only";

import { and, count, eq, gte } from "drizzle-orm";

import { isListed } from "@/lib/data/catalog-search";
import { productQuestions, products } from "@/lib/db/schema";
import { withTransaction } from "@/lib/db/tx";
import { startOfDayVN } from "@/lib/domain/datetime";
import { QUESTIONS_PER_DAY } from "@/lib/domain/questions";
import { lockUser, ORDER_TX } from "@/lib/orders/locks";
import type { QuestionInput } from "@/lib/validation/after-sales";

export type AskResult =
  { ok: true } | { ok: false; reason: "not_found" | "too_many" };

/**
 * Stores a question; it becomes public once the shop answers it (PLAN 5.6).
 * The user row is locked while the questions of the day are counted, so six
 * tabs do not get six questions in. The same question sent again while the
 * first one waits changes nothing.
 */
export function askQuestion(
  userId: number,
  { productId, question }: QuestionInput,
  now: Date,
): Promise<AskResult> {
  return withTransaction(async (tx): Promise<AskResult> => {
    await lockUser(tx, userId);
    const [product] = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, productId), isListed()));
    if (!product) return { ok: false, reason: "not_found" };

    const [waiting] = await tx
      .select({ id: productQuestions.id })
      .from(productQuestions)
      .where(
        and(
          eq(productQuestions.userId, userId),
          eq(productQuestions.productId, productId),
          eq(productQuestions.question, question),
          eq(productQuestions.status, "pending"),
        ),
      )
      .limit(1);
    if (waiting) return { ok: true };

    const [today] = await tx
      .select({ total: count() })
      .from(productQuestions)
      .where(
        and(
          eq(productQuestions.userId, userId),
          gte(productQuestions.createdAt, startOfDayVN(now)),
        ),
      );
    if ((today?.total ?? 0) >= QUESTIONS_PER_DAY) {
      return { ok: false, reason: "too_many" };
    }
    await tx.insert(productQuestions).values({
      productId,
      userId,
      question,
      createdAt: now,
      updatedAt: now,
    });
    return { ok: true };
  }, ORDER_TX);
}
