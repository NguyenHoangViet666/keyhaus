import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  answerQuestionAction,
  replyReviewAction,
  setQuestionStatusAction,
  setReviewStatusAction,
} from "@/lib/actions/admin/feedback";
import { askQuestion } from "@/lib/after-sales/questions";
import {
  listQuestions,
  listReviews,
  readQuestionFilters,
  readReviewFilters,
} from "@/lib/data/admin/feedback";
import { selectQuestions } from "@/lib/data/catalog-queries";
import { closeDb } from "@/lib/db/client";

import {
  ACCOUNTS,
  auditOf,
  idOf,
  lastMailId,
  mailsSince,
  signInAs,
} from "./helpers/admin";
import { form, nextCacheMock, resetBrowsers } from "./helpers/next-request";
import { createCustomer, resetShop, type TestVariant } from "./helpers/shop";
import { query, scalar } from "./helpers/test-db";

vi.mock(
  "next/headers",
  async () => (await import("./helpers/next-request")).nextHeadersMock,
);
vi.mock(
  "next/navigation",
  async () => (await import("./helpers/next-request")).nextNavigationMock,
);
vi.mock(
  "next/cache",
  async () => (await import("./helpers/next-request")).nextCacheMock,
);
vi.mock(
  "next/server",
  async () => (await import("./helpers/next-request")).nextServerMock,
);

// PLAN 6.9: what staff do with reviews and questions.

let shop: TestVariant[];

beforeAll(async () => {
  shop = await resetShop();
});

beforeEach(async () => {
  resetBrowsers();
  await signInAs(ACCOUNTS.staff);
  nextCacheMock.updateTag.mockClear();
});

afterAll(closeDb);

describe("reviews", () => {
  /** A product with several published reviews. */
  const reviewed = async () => {
    const [row] = await query<{ productId: number; reviewId: number }>(
      `SELECT product_id AS productId, MIN(id) AS reviewId FROM reviews
        WHERE status = 'published' GROUP BY product_id
        HAVING COUNT(*) > 1 AND MIN(rating) < MAX(rating)
        ORDER BY product_id LIMIT 1`,
    );
    if (!row) throw new Error("the seed has no product with reviews");
    return row;
  };
  const shownRating = async (productId: number) => {
    const [row] = await query<{ average: string; total: number }>(
      "SELECT rating_avg AS average, rating_count AS total FROM products WHERE id = ?",
      [productId],
    );
    return { average: Number(row?.average), total: row?.total };
  };
  const trueRating = async (productId: number) => {
    const [row] = await query<{ average: string; total: number }>(
      `SELECT ROUND(COALESCE(AVG(rating), 0), 1) AS average, COUNT(*) AS total
        FROM reviews WHERE product_id = ? AND status = 'published'`,
      [productId],
    );
    return { average: Number(row?.average), total: row?.total };
  };
  const setStatus = (id: number, status: string) =>
    setReviewStatusAction(null, form({ id: String(id), status }));

  it("counts a hidden review out of the rating, and back in", async () => {
    const { productId, reviewId } = await reviewed();
    const before = await shownRating(productId);
    const entries = await auditOf(() => setStatus(reviewId, "hidden"));
    expect(entries).toMatchObject([
      {
        actorId: await idOf(ACCOUNTS.staff),
        action: "review.status_change",
        entityId: String(reviewId),
        changes: { status: ["published", "hidden"] },
      },
    ]);
    const hidden = await shownRating(productId);
    expect(hidden.total).toBe((before.total ?? 0) - 1);
    expect(hidden).toEqual(await trueRating(productId));
    expect(nextCacheMock.updateTag).toHaveBeenCalledWith(
      `product:${productId}`,
    );
    // Twice is no change.
    expect(await auditOf(() => setStatus(reviewId, "hidden"))).toEqual([]);
    await setStatus(reviewId, "published");
    expect(await shownRating(productId)).toEqual(before);
  });

  it("stays right when several are hidden at the same moment", async () => {
    const { productId } = await reviewed();
    const rows = await query<{ id: number }>(
      "SELECT id FROM reviews WHERE product_id = ? AND status = 'published'",
      [productId],
    );
    const results = await Promise.all(
      rows.map(({ id }) => setStatus(id, "hidden")),
    );
    expect(results.every((result) => result.ok)).toBe(true);
    expect(await shownRating(productId)).toEqual({ average: 0, total: 0 });
    await Promise.all(rows.map(({ id }) => setStatus(id, "published")));
    expect(await shownRating(productId)).toEqual(await trueRating(productId));
  });

  it("replies in public, and takes the reply back", async () => {
    const { reviewId } = await reviewed();
    await query("UPDATE reviews SET admin_reply = NULL WHERE id = ?", [
      reviewId,
    ]);
    const reply = (text: string) =>
      replyReviewAction(null, form({ id: String(reviewId), reply: text }));
    const entries = await auditOf(() => reply("Cảm ơn bạn.\r\nHẹn gặp lại."));
    expect(entries[0]).toMatchObject({
      action: "review.reply",
      changes: { admin_reply: [null, "Cảm ơn bạn.\nHẹn gặp lại."] },
    });
    expect(await reply("a".repeat(1001))).toMatchObject({ ok: false });
    await reply("  ");
    expect(
      await query("SELECT admin_reply AS reply FROM reviews WHERE id = ?", [
        reviewId,
      ]),
    ).toEqual([{ reply: null }]);
    expect(
      (await listReviews(readReviewFilters({ reply: "no" }), 1)).items.every(
        (review) => review.reply === null,
      ),
    ).toBe(true);
  });
});

describe("questions", () => {
  const ask = async (question: string) => {
    const { userId, email } = await createCustomer();
    const productId = shop[0]?.productId ?? 0;
    await askQuestion(userId, { productId, question }, new Date());
    const id = await scalar(
      "SELECT MAX(id) FROM product_questions WHERE user_id = ?",
      [userId],
    );
    return { id, email, productId };
  };
  const answer = (id: number, text: string) =>
    answerQuestionAction(null, form({ id: String(id), answer: text }));
  const setStatus = (id: number, status: string) =>
    setQuestionStatusAction(null, form({ id: String(id), status }));
  const isPublic = async (productId: number, question: string) =>
    (await selectQuestions(productId)).some((row) => row.question === question);

  it("becomes public with its first answer, and the customer gets one mail", async () => {
    const question = "Bàn phím này <b>gõ</b> có ồn không?";
    const { id, email, productId } = await ask(question);
    expect(await isPublic(productId, question)).toBe(false);
    const mailId = await lastMailId();
    const entries = await auditOf(() =>
      answer(id, "Êm, đo khoảng 45 dB.\n\nCó thể thêm foam."),
    );
    expect(await isPublic(productId, question)).toBe(true);
    expect(entries[0]).toMatchObject({
      action: "question.answer",
      entityType: "product_question",
      changes: { status: ["pending", "published"] },
    });
    const [mail] = await mailsSince(mailId);
    expect(mail?.to).toBe(email);
    expect(mail?.html).toContain("45 dB");
    expect(mail?.html).not.toContain("<b>gõ</b>");
    expect(mail?.text).toContain("#hoi-dap");

    await answer(id, "Êm, khoảng 42 dB.");
    expect(await mailsSince(mailId)).toHaveLength(1);
    expect(
      await query(
        "SELECT answer, answered_by AS answeredBy FROM product_questions WHERE id = ?",
        [id],
      ),
    ).toEqual([
      {
        answer: "Êm, khoảng 42 dB.",
        answeredBy: await idOf(ACCOUNTS.staff),
      },
    ]);
  });

  it("hides and shows, back to the queue when it has no answer", async () => {
    const open = await ask("Còn màu xanh không shop?");
    const statusOf = async (id: number) =>
      (
        await query<{ status: string }>(
          "SELECT status FROM product_questions WHERE id = ?",
          [id],
        )
      )[0]?.status;
    await setStatus(open.id, "hidden");
    expect(await answer(open.id, "Còn bạn nhé.")).toMatchObject({ ok: false });
    await setStatus(open.id, "published");
    expect(await statusOf(open.id)).toBe("pending");
    await answer(open.id, "Còn bạn nhé.");
    await setStatus(open.id, "hidden");
    expect(await isPublic(open.productId, "Còn màu xanh không shop?")).toBe(
      false,
    );
    await setStatus(open.id, "published");
    expect(await statusOf(open.id)).toBe("published");
    expect(await setStatus(open.id, "pending")).toMatchObject({ ok: false });
  });

  it("two answers at once send one mail", async () => {
    const { id } = await ask("Bảo hành mấy tháng?");
    const mailId = await lastMailId();
    await Promise.all([answer(id, "12 tháng."), answer(id, "Mười hai tháng.")]);
    expect(await mailsSince(mailId)).toHaveLength(1);
  });

  it("lists what waits for an answer first", async () => {
    const { id } = await ask("Có bán lẻ switch không?");
    const { items } = await listQuestions(readQuestionFilters({}), 1);
    const states = items.map((row) => row.status === "pending");
    expect(states).toEqual([...states].sort((a, b) => Number(b) - Number(a)));
    const found = await listQuestions(
      readQuestionFilters({ q: "bán lẻ switch", status: "pending" }),
      1,
    );
    expect(found.items.map((row) => row.id)).toEqual([id]);
  });
});
