import "server-only";

import {
  and,
  count,
  desc,
  eq,
  isNotNull,
  isNull,
  like,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";

import { db } from "@/lib/db/client";
import {
  orders,
  productQuestions,
  products,
  reviews,
  users,
} from "@/lib/db/schema";
import {
  QUESTION_STATUSES,
  REVIEW_STATUSES,
  type ProductStatus,
  type QuestionStatus,
  type ReviewStatus,
} from "@/lib/domain/enums";
import { normalize } from "@/lib/domain/text";
import {
  choiceParam,
  textParam,
  type RawParams,
} from "@/lib/validation/admin/lists";

import { containing, pageOf, type PageOf } from "./paging";

type AboutProduct = { name: string; slug: string; status: ProductStatus };

export type ReviewFilters = {
  q: string;
  status: ReviewStatus | null;
  rating: "1" | "2" | "3" | "4" | "5" | null;
  reply: "yes" | "no" | null;
};

export const readReviewFilters = (params: RawParams): ReviewFilters => ({
  q: textParam(params.q),
  status: choiceParam(params.status, REVIEW_STATUSES),
  rating: choiceParam(params.rating, ["1", "2", "3", "4", "5"]),
  reply: choiceParam(params.reply, ["yes", "no"]),
});

export type AdminReviewRow = {
  id: number;
  product: AboutProduct;
  customer: string;
  orderCode: string;
  rating: number;
  title: string;
  body: string;
  status: ReviewStatus;
  reply: string | null;
  at: number;
};

export function listReviews(
  filters: ReviewFilters,
  page: number,
): Promise<PageOf<AdminReviewRow>> {
  const text = containing(filters.q);
  const where = and(
    filters.q === ""
      ? undefined
      : or(
          like(products.searchText, containing(normalize(filters.q))),
          like(users.fullName, text),
          like(users.email, text),
          like(reviews.title, text),
          like(reviews.body, text),
        ),
    filters.status ? eq(reviews.status, filters.status) : undefined,
    filters.rating ? eq(reviews.rating, Number(filters.rating)) : undefined,
    filters.reply === "yes" ? isNotNull(reviews.adminReply) : undefined,
    filters.reply === "no" ? isNull(reviews.adminReply) : undefined,
  );
  return pageOf(
    page,
    async () => {
      const [row] = await db
        .select({ total: count() })
        .from(reviews)
        .innerJoin(products, eq(products.id, reviews.productId))
        .innerJoin(users, eq(users.id, reviews.userId))
        .where(where);
      return row?.total ?? 0;
    },
    async ({ limit, offset }) => {
      const rows = await db
        .select({
          id: reviews.id,
          product: {
            name: products.name,
            slug: products.slug,
            status: products.status,
          },
          customer: users.fullName,
          orderCode: orders.code,
          rating: reviews.rating,
          title: reviews.title,
          body: reviews.body,
          status: reviews.status,
          reply: reviews.adminReply,
          at: reviews.createdAt,
        })
        .from(reviews)
        .innerJoin(products, eq(products.id, reviews.productId))
        .innerJoin(users, eq(users.id, reviews.userId))
        .innerJoin(orders, eq(orders.id, reviews.orderId))
        .where(where)
        .orderBy(desc(reviews.createdAt), desc(reviews.id))
        .limit(limit)
        .offset(offset);
      return rows.map((row) => ({ ...row, at: row.at.getTime() }));
    },
  );
}

export type QuestionFilters = { q: string; status: QuestionStatus | null };

export const readQuestionFilters = (params: RawParams): QuestionFilters => ({
  q: textParam(params.q),
  status: choiceParam(params.status, QUESTION_STATUSES),
});

export type AdminQuestionRow = {
  id: number;
  product: AboutProduct;
  customer: string;
  question: string;
  answer: string | null;
  answeredBy: string | null;
  status: QuestionStatus;
  at: number;
};

/** Questions that wait for an answer come first. */
export function listQuestions(
  filters: QuestionFilters,
  page: number,
): Promise<PageOf<AdminQuestionRow>> {
  const text = containing(filters.q);
  const answerer = alias(users, "answerer");
  const where = and(
    filters.q === ""
      ? undefined
      : or(
          like(products.searchText, containing(normalize(filters.q))),
          like(users.fullName, text),
          like(users.email, text),
          like(productQuestions.question, text),
          like(productQuestions.answer, text),
        ),
    filters.status ? eq(productQuestions.status, filters.status) : undefined,
  );
  return pageOf(
    page,
    async () => {
      const [row] = await db
        .select({ total: count() })
        .from(productQuestions)
        .innerJoin(products, eq(products.id, productQuestions.productId))
        .innerJoin(users, eq(users.id, productQuestions.userId))
        .where(where);
      return row?.total ?? 0;
    },
    async ({ limit, offset }) => {
      const rows = await db
        .select({
          id: productQuestions.id,
          product: {
            name: products.name,
            slug: products.slug,
            status: products.status,
          },
          customer: users.fullName,
          question: productQuestions.question,
          answer: productQuestions.answer,
          answeredBy: answerer.fullName,
          status: productQuestions.status,
          at: productQuestions.createdAt,
        })
        .from(productQuestions)
        .innerJoin(products, eq(products.id, productQuestions.productId))
        .innerJoin(users, eq(users.id, productQuestions.userId))
        .leftJoin(answerer, eq(answerer.id, productQuestions.answeredBy))
        .where(where)
        .orderBy(
          desc(sql`${productQuestions.status} = 'pending'`),
          desc(productQuestions.createdAt),
          desc(productQuestions.id),
        )
        .limit(limit)
        .offset(offset);
      return rows.map((row) => ({ ...row, at: row.at.getTime() }));
    },
  );
}
