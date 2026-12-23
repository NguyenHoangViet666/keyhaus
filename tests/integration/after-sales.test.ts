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
  askQuestionAction,
  requestReturnAction,
  saveReviewAction,
} from "@/lib/actions/after-sales";
import { loginAction } from "@/lib/actions/auth";
import { askQuestion } from "@/lib/after-sales/questions";
import { requestReturn } from "@/lib/after-sales/returns";
import { refreshRating, saveReview } from "@/lib/after-sales/reviews";
import {
  getOwnReviews,
  getReturnOptions,
  getReviewBox,
  listPointChanges,
  listReturns,
  listWaitingQuestions,
} from "@/lib/data/after-sales";
import { getProduct, getQuestions, getReviews } from "@/lib/data/catalog";
import { closeDb } from "@/lib/db/client";
import { withTransaction } from "@/lib/db/tx";
import { ORDER_TX } from "@/lib/orders/locks";

import {
  form,
  nextCacheMock,
  NotFoundSignal,
  redirectOf,
  resetBrowsers,
  runAfterTasks,
  switchBrowser,
} from "./helpers/next-request";
import { raceFor, values } from "./helpers/race";
import {
  addFlashSale,
  createCustomer,
  deliver,
  order,
  orderRow,
  resetShop,
  setPoints,
  setVariant,
  type TestVariant,
} from "./helpers/shop";
import { query, scalar } from "./helpers/test-db";
import { TEST_PASSWORD } from "./helpers/users";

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

// PLAN 6.9, 12.1, 13: reviews, questions and return requests against MySQL.

const DAY = 24 * 60 * 60 * 1000;

let a: TestVariant;
let b: TestVariant;

type Customer = Awaited<ReturnType<typeof createCustomer>>;

const userLock = (userId: number) => ({
  sql: "SELECT id FROM users WHERE id = ? FOR UPDATE",
  params: [userId],
});

async function signIn({ email }: Customer): Promise<void> {
  switchBrowser(email);
  await redirectOf(loginAction(null, form({ email, password: TEST_PASSWORD })));
}

/** An order of the customer that arrived at `at`. */
async function received(
  { userId }: Customer,
  lines: Parameters<typeof order>[1],
  at = new Date(),
): Promise<string> {
  const { order: placed } = await order(userId, lines);
  await deliver(placed.code, at);
  return placed.code;
}

const lineIds = async (code: string): Promise<number[]> =>
  (
    await query<{ id: number }>(
      `SELECT i.id FROM order_items i JOIN orders o ON o.id = i.order_id
        WHERE o.code = ? ORDER BY i.id`,
      [code],
    )
  ).map((row) => row.id);

/** Units in requests that were not rejected, for one order line. */
const heldUnits = (orderItemId: number) =>
  scalar(
    `SELECT COALESCE(SUM(i.quantity), 0) FROM return_items i
      JOIN return_requests r ON r.id = i.return_request_id
      WHERE i.order_item_id = ? AND r.status <> 'rejected'`,
    [orderItemId],
  );

const requestCount = (code: string) =>
  scalar(
    `SELECT COUNT(*) FROM return_requests r JOIN orders o ON o.id = r.order_id
      WHERE o.code = ?`,
    [code],
  );

const wants = (
  code: string,
  items: ReadonlyArray<readonly [orderItemId: number, quantity: number]>,
) => ({
  code,
  reason: "defective" as const,
  note: null,
  items: items.map(([orderItemId, quantity]) => ({ orderItemId, quantity })),
});

beforeAll(async () => {
  [a, b] = (await resetShop()) as [TestVariant, TestVariant];
});

beforeEach(async () => {
  resetBrowsers();
  await runAfterTasks();
  for (const mock of Object.values(nextCacheMock)) mock.mockClear();
  await setVariant(a.id, { price: 300_000, stock: 50, weight_g: 500 });
  await setVariant(b.id, { price: 500_000, stock: 50, weight_g: 500 });
  await query("UPDATE flash_sales SET is_active = 0");
  await query("DELETE FROM reviews");
});

afterAll(async () => {
  await runAfterTasks();
  await closeDb();
});

describe("return requests: how many units", () => {
  it("takes part of an order, then the rest, then nothing more", async () => {
    const customer = await createCustomer();
    const { userId } = customer;
    const code = await received(customer, [
      [a.id, 3],
      [b.id, 1],
    ]);
    const [lineA, lineB] = (await lineIds(code)) as [number, number];
    const now = new Date();

    const first = await requestReturn(
      userId,
      { ...wants(code, [[lineA, 2]]), note: "Kẹt phím\nEsc" },
      now,
    );
    expect(first).toMatchObject({ ok: true });
    expect((await getReturnOptions(userId, code, now))?.lines).toEqual([
      { orderItemId: lineA, remaining: 1 },
      { orderItemId: lineB, remaining: 1 },
    ]);

    expect(
      await requestReturn(userId, wants(code, [[lineA, 2]]), now),
    ).toMatchObject({
      ok: false,
      reason: "too_many",
      message: `${a.productName}, ${a.name}: chỉ còn trả được 1 chiếc.`,
    });
    expect(
      await requestReturn(
        userId,
        wants(code, [
          [lineA, 1],
          [lineB, 1],
        ]),
        now,
      ),
    ).toMatchObject({ ok: true });
    expect(
      await requestReturn(userId, wants(code, [[lineB, 1]]), now),
    ).toMatchObject({ ok: false, reason: "too_many" });
    expect(await heldUnits(lineA)).toBe(3);
    expect(await heldUnits(lineB)).toBe(1);

    const list = await listReturns(userId);
    expect(list).toMatchObject({ total: 2, page: 1, pageCount: 1 });
    expect(list.items[1]).toMatchObject({
      orderCode: code,
      status: "requested",
      reason: "defective",
      note: "Kẹt phím\nEsc",
      refundAmount: null,
      rejection: null,
      items: [{ productName: a.productName, variantName: a.name, quantity: 2 }],
    });
  });

  it("two requests at once never add up to more than was bought", async () => {
    const customer = await createCustomer();
    const { userId } = customer;
    for (let round = 0; round < 3; round += 1) {
      const code = await received(customer, [[a.id, 3]]);
      const [line] = (await lineIds(code)) as [number];
      const now = new Date();
      const results = values(
        await raceFor(userLock(userId), [
          () => requestReturn(userId, wants(code, [[line, 2]]), now),
          () => requestReturn(userId, wants(code, [[line, 2]]), now),
        ]),
      );
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.find((result) => !result.ok)).toMatchObject({
        reason: "too_many",
      });
      expect(await heldUnits(line)).toBe(2);
      expect(await requestCount(code)).toBe(1);
    }
  });

  it("counts the two lines of one variant split by a flash sale apart", async () => {
    await addFlashSale(a.id, { salePrice: 200_000, quota: 2 });
    const customer = await createCustomer();
    const { userId } = customer;
    const code = await received(customer, [[a.id, 5]]);
    const lines = await query<{ id: number; quantity: number }>(
      `SELECT i.id, i.quantity FROM order_items i JOIN orders o ON o.id = i.order_id
        WHERE o.code = ? ORDER BY i.id`,
      [code],
    );
    expect(lines.map((line) => line.quantity).sort()).toEqual([2, 3]);
    const sale = lines.find((line) => line.quantity === 2)!.id;
    const regular = lines.find((line) => line.quantity === 3)!.id;
    const now = new Date();

    // Five units of the variant were bought, but only two at the sale price.
    expect(
      await requestReturn(userId, wants(code, [[sale, 3]]), now),
    ).toMatchObject({ ok: false, reason: "too_many" });

    const both = wants(code, [
      [sale, 2],
      [regular, 2],
    ]);
    const results = values(
      await raceFor(userLock(userId), [
        () => requestReturn(userId, both, now),
        () => requestReturn(userId, both, now),
        () => requestReturn(userId, wants(code, [[regular, 1]]), now),
      ]),
    );
    expect(results[2]).toMatchObject({ ok: true });
    expect(results.filter((result) => result.ok)).toHaveLength(2);
    expect(await heldUnits(sale)).toBe(2);
    expect(await heldUnits(regular)).toBe(3);
  });

  it("gives the units of a rejected request back, not those of others", async () => {
    const customer = await createCustomer();
    const { userId } = customer;
    const code = await received(customer, [[a.id, 1]]);
    const [line] = (await lineIds(code)) as [number];
    const now = new Date();
    const again = () => requestReturn(userId, wants(code, [[line, 1]]), now);

    const first = await again();
    if (!first.ok) throw new Error("refused");
    for (const status of ["requested", "approved", "received", "refunded"]) {
      await query("UPDATE return_requests SET status = ? WHERE code = ?", [
        status,
        first.code,
      ]);
      expect(await again()).toMatchObject({ ok: false, reason: "too_many" });
    }
    await query(
      `UPDATE return_requests SET status = 'rejected', refund_amount = 5,
        admin_note = 'Vỏ hộp bị cắt' WHERE code = ?`,
      [first.code],
    );
    expect((await listReturns(userId)).items[0]).toMatchObject({
      status: "rejected",
      rejection: "Vỏ hộp bị cắt",
      refundAmount: null,
    });
    expect(await again()).toMatchObject({ ok: true });
    expect(await again()).toMatchObject({ ok: false, reason: "too_many" });
  });

  it("refuses an empty request and lines of another order", async () => {
    const customer = await createCustomer();
    const { userId } = customer;
    const code = await received(customer, [[a.id, 1]]);
    const other = await received(customer, [[a.id, 1]]);
    const [line] = (await lineIds(code)) as [number];
    const [foreign] = (await lineIds(other)) as [number];
    const now = new Date();
    expect(
      await requestReturn(userId, wants(code, [[line, 0]]), now),
    ).toMatchObject({ ok: false, reason: "nothing_chosen" });
    expect(
      await requestReturn(
        userId,
        wants(code, [
          [line, 1],
          [foreign, 1],
        ]),
        now,
      ),
    ).toMatchObject({ ok: false, reason: "unknown_line" });
    expect(await requestCount(code)).toBe(0);
  });
});

describe("return requests: which orders, how long", () => {
  it("ends exactly 7 days after delivery", async () => {
    const customer = await createCustomer();
    const { userId } = customer;
    const at = new Date("2026-12-01T03:00:00.000Z");
    const end = at.getTime() + 7 * DAY;
    const code = await received(customer, [[a.id, 2]], at);
    const [line] = (await lineIds(code)) as [number];
    const ask = (now: number) =>
      requestReturn(userId, wants(code, [[line, 1]]), new Date(now));

    // Still `delivered` in the table: nobody has settled the order yet.
    expect(await ask(end)).toMatchObject({
      ok: false,
      reason: "expired",
      message: expect.stringContaining("7 ngày"),
    });
    expect(await getReturnOptions(userId, code, new Date(end))).toMatchObject({
      refusal: "expired",
      deadline: end,
    });
    expect((await orderRow(code)).status).toBe("delivered");
    expect(await requestCount(code)).toBe(0);

    expect(await ask(end - 1)).toMatchObject({ ok: true });
  });

  it("only takes delivered orders", async () => {
    const customer = await createCustomer();
    const { userId } = customer;
    const code = await received(customer, [[a.id, 1]]);
    const [line] = (await lineIds(code)) as [number];
    const now = new Date();
    for (const [status, reason] of [
      ["pending_payment", "not_delivered"],
      ["pending", "not_delivered"],
      ["confirmed", "not_delivered"],
      ["shipping", "not_delivered"],
      ["cancelled", "not_delivered"],
      ["completed", "closed"],
    ]) {
      await query("UPDATE orders SET status = ? WHERE code = ?", [
        status,
        code,
      ]);
      expect(
        await requestReturn(userId, wants(code, [[line, 1]]), now),
      ).toMatchObject({ ok: false, reason });
    }
    expect(await requestCount(code)).toBe(0);
  });

  it("does not know the orders of somebody else", async () => {
    const owner = await createCustomer();
    const stranger = await createCustomer();
    const code = await received(owner, [[a.id, 1]]);
    const [line] = (await lineIds(code)) as [number];
    const now = new Date();
    expect(
      await requestReturn(stranger.userId, wants(code, [[line, 1]]), now),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(await getReturnOptions(stranger.userId, code, now)).toBeNull();

    await requestReturn(owner.userId, wants(code, [[line, 1]]), now);
    expect((await listReturns(stranger.userId)).items).toEqual([]);
    expect(
      (await listReturns(stranger.userId, { orderCode: code })).total,
    ).toBe(0);
    expect((await listReturns(owner.userId, { orderCode: code })).total).toBe(
      1,
    );
  });
});

describe("requestReturnAction", () => {
  const send = (code: string, fields: Record<string, string>) =>
    requestReturnAction(null, form({ code, reason: "wrong_item", ...fields }));

  it("stores the request, mails the customer and goes to the list", async () => {
    const customer = await createCustomer();
    const code = await received(customer, [
      [a.id, 1],
      [b.id, 2],
    ]);
    const [lineA, lineB] = (await lineIds(code)) as [number, number];
    await signIn(customer);

    const target = await redirectOf(
      send(code, {
        [`qty-${lineA}`]: "0",
        [`qty-${lineB}`]: "2",
        note: "Đặt <b>trắng</b>, nhận đen",
      }),
    );
    const [request] = (await listReturns(customer.userId)).items;
    expect(target).toBe(`/account/returns?sent=${request?.code}`);
    expect(request).toMatchObject({
      orderCode: code,
      reason: "wrong_item",
      note: "Đặt <b>trắng</b>, nhận đen",
      items: [{ productName: b.productName, quantity: 2 }],
    });

    const mails = await query<{ subject: string; html: string; text: string }>(
      "SELECT subject, html, text FROM outbox_emails WHERE `to` = ? AND subject LIKE '%đổi trả%'",
      [customer.email],
    );
    expect(mails).toHaveLength(1);
    expect(mails[0]?.subject).toBe(`Đã nhận yêu cầu đổi trả ${request?.code}`);
    expect(mails[0]?.text).toContain(`2 × ${b.productName}, ${b.name}`);
    expect(mails[0]?.html).not.toContain("<b>trắng</b>");
  });

  it("keeps what was typed when something is missing", async () => {
    const customer = await createCustomer();
    const code = await received(customer, [[a.id, 1]]);
    const [line] = (await lineIds(code)) as [number];
    await signIn(customer);

    expect(
      await requestReturnAction(
        null,
        form({ code, [`qty-${line}`]: "1", note: "Hỏng" }),
      ),
    ).toMatchObject({
      ok: false,
      fieldErrors: { reason: ["Chọn lý do đổi trả"] },
      values: { reason: "", note: "Hỏng" },
    });
    expect(await send(code, { [`qty-${line}`]: "0" })).toMatchObject({
      ok: false,
      error: "Chọn số lượng cần trả cho ít nhất một sản phẩm.",
      values: { reason: "wrong_item" },
    });
    expect(await send(code, { [`qty-${line}`]: "9" })).toMatchObject({
      ok: false,
      error: `${a.productName}, ${a.name}: chỉ còn trả được 1 chiếc.`,
    });
    for (const quantity of ["-1", "1.5", "abc"]) {
      expect(await send(code, { [`qty-${line}`]: quantity })).toMatchObject({
        ok: false,
        error: "Số lượng cần trả chưa hợp lệ.",
      });
    }
    expect(await requestCount(code)).toBe(0);
  });

  it("is a 404 for an order of somebody else, a login without a session", async () => {
    const owner = await createCustomer();
    const stranger = await createCustomer();
    const code = await received(owner, [[a.id, 1]]);
    const [line] = (await lineIds(code)) as [number];

    switchBrowser("anonymous");
    expect(await redirectOf(send(code, { [`qty-${line}`]: "1" }))).toBe(
      `/login?next=${encodeURIComponent(`/account/orders/${code}/return`)}`,
    );
    await signIn(stranger);
    await expect(send(code, { [`qty-${line}`]: "1" })).rejects.toBeInstanceOf(
      NotFoundSignal,
    );
    expect(await requestCount(code)).toBe(0);
  });
});

describe("reviews", () => {
  const review = (fields: Partial<Parameters<typeof saveReview>[1]> = {}) => ({
    productId: a.productId,
    rating: 4,
    title: "Gõ êm",
    body: "Dùng một tuần vẫn êm.",
    ...fields,
  });
  const ratingOf = async (productId: number) => {
    const [row] = await query<{ average: string; total: number }>(
      "SELECT rating_avg AS average, rating_count AS total FROM products WHERE id = ?",
      [productId],
    );
    return row && { average: Number(row.average), total: row.total };
  };
  const reviewsOf = (userId: number) =>
    query<{ rating: number; orderId: number; status: string }>(
      "SELECT rating, order_id AS orderId, status FROM reviews WHERE user_id = ?",
      [userId],
    );
  /** A customer who has received product a. */
  const buyer = async () => {
    const customer = await createCustomer();
    const code = await received(customer, [[a.id, 1]]);
    return { ...customer, code };
  };

  it("only from people who have received the product", async () => {
    const customer = await createCustomer();
    const { userId } = customer;
    const now = new Date();
    const refused = { ok: false, reason: "not_received" };
    expect(await getReviewBox(userId, a.productId, now)).toBeNull();
    expect(await saveReview(userId, review(), now)).toEqual(refused);

    // An order of another product does not count.
    await received(customer, [[b.id, 1]]);
    expect(await getReviewBox(userId, a.productId, now)).toBeNull();
    expect(await saveReview(userId, review(), now)).toEqual(refused);

    const { code, id } = (await order(userId, [[a.id, 1]])).order;
    for (const status of [
      "pending_payment",
      "pending",
      "confirmed",
      "shipping",
      "cancelled",
    ]) {
      await query("UPDATE orders SET status = ? WHERE id = ?", [status, id]);
      expect(await getReviewBox(userId, a.productId, now)).toBeNull();
      expect(await saveReview(userId, review(), now)).toEqual(refused);
    }
    expect(await reviewsOf(userId)).toEqual([]);

    for (const status of ["delivered", "completed"]) {
      await query("DELETE FROM reviews WHERE user_id = ?", [userId]);
      await query("UPDATE orders SET status = ? WHERE code = ?", [
        status,
        code,
      ]);
      expect(await getReviewBox(userId, a.productId, now)).toEqual({
        review: null,
      });
      expect(await saveReview(userId, review(), now)).toEqual({
        ok: true,
        created: true,
      });
      expect(await reviewsOf(userId)).toEqual([
        { rating: 4, orderId: id, status: "published" },
      ]);
    }
  });

  it("two reviews sent at once become one", async () => {
    for (let round = 0; round < 3; round += 1) {
      const { userId } = await buyer();
      const now = new Date();
      const results = values(
        await raceFor(userLock(userId), [
          () => saveReview(userId, review({ rating: 5 }), now),
          () => saveReview(userId, review({ rating: 5 }), now),
        ]),
      );
      expect(results).toContainEqual({ ok: true, created: true });
      expect(results).toContainEqual({ ok: true, created: false });
      expect(await reviewsOf(userId)).toHaveLength(1);
    }
    expect(await ratingOf(a.productId)).toEqual({ average: 5, total: 3 });
  });

  it("counts reviews of several customers sent at once", async () => {
    const customers = [await buyer(), await buyer(), await buyer()];
    const now = new Date();
    const results = values(
      await raceFor(
        {
          sql: "SELECT id FROM products WHERE id = ? FOR UPDATE",
          params: [a.productId],
        },
        customers.map(
          ({ userId }, index) =>
            () =>
              saveReview(userId, review({ rating: index + 3 }), now),
        ),
      ),
    );
    expect(results.every((result) => result.ok)).toBe(true);
    // 3, 4 and 5 stars.
    expect(await ratingOf(a.productId)).toEqual({ average: 4, total: 3 });
  });

  it("can be changed for 30 days, not a millisecond longer", async () => {
    const { userId } = await buyer();
    const written = new Date("2026-11-01T03:00:00.000Z");
    const end = written.getTime() + 30 * DAY;
    await saveReview(userId, review({ rating: 2 }), written);
    const at = async (now: number) =>
      (await getOwnReviews(userId, [a.productId], new Date(now))).get(
        a.productId,
      );

    expect(await at(end - 1)).toMatchObject({ rating: 2, editable: true });
    expect(
      await saveReview(userId, review({ rating: 5 }), new Date(end - 1)),
    ).toEqual({ ok: true, created: false });
    // Changing it does not start another 30 days.
    expect(await at(end)).toMatchObject({
      rating: 5,
      editable: false,
      createdAt: written.getTime(),
    });
    expect(
      await saveReview(userId, review({ rating: 1 }), new Date(end)),
    ).toEqual({ ok: false, reason: "too_old" });
    expect(await ratingOf(a.productId)).toEqual({ average: 5, total: 1 });
  });

  it("computes the rating from published reviews only", async () => {
    const [one, two, three] = [await buyer(), await buyer(), await buyer()];
    const now = new Date();
    // What was there before does not matter: nothing is added up by hand.
    await query(
      "UPDATE products SET rating_avg = 1.1, rating_count = 99 WHERE id = ?",
      [a.productId],
    );
    await saveReview(one.userId, review({ rating: 5 }), now);
    await saveReview(two.userId, review({ rating: 4 }), now);
    await saveReview(three.userId, review({ rating: 4 }), now);
    expect(await ratingOf(a.productId)).toEqual({ average: 4.3, total: 3 });

    // The shop hides one (PLAN 6.9, admin side in Phase 8).
    const hide = () =>
      withTransaction(async (tx) => {
        await refreshRating(tx, a.productId, now);
      }, ORDER_TX);
    await query("UPDATE reviews SET status = 'hidden' WHERE user_id = ?", [
      one.userId,
    ]);
    await hide();
    expect(await ratingOf(a.productId)).toEqual({ average: 4, total: 2 });

    // Its author can change it, which does not bring it back.
    expect(await getReviewBox(one.userId, a.productId, now)).toMatchObject({
      review: { hidden: true },
    });
    await saveReview(one.userId, review({ rating: 1 }), now);
    expect(await reviewsOf(one.userId)).toMatchObject([
      { rating: 1, status: "hidden" },
    ]);
    expect(await ratingOf(a.productId)).toEqual({ average: 4, total: 2 });

    await query("DELETE FROM reviews");
    await hide();
    expect(await ratingOf(a.productId)).toEqual({ average: 0, total: 0 });
  });

  it("the action refreshes that product and shows the new rating", async () => {
    const customer = await buyer();
    await signIn(customer);
    const fields = {
      productId: String(a.productId),
      path: "/p/x",
      rating: "5",
      title: " Êm ",
      body: "<img src=x onerror=alert(1)>",
    };
    expect(await saveReviewAction(null, form(fields))).toMatchObject({
      ok: true,
      message: "Đã đăng đánh giá.",
    });
    expect(nextCacheMock.updateTag.mock.calls).toEqual([
      [`product:${a.productId}`],
    ]);
    const [{ slug } = { slug: "" }] = await query<{ slug: string }>(
      "SELECT slug FROM products WHERE id = ?",
      [a.productId],
    );
    expect(await getProduct(slug)).toMatchObject({
      ratingAvg: 5,
      ratingCount: 1,
    });
    expect((await getReviews(a.productId, null, 1)).items).toMatchObject([
      { title: "Êm", body: "<img src=x onerror=alert(1)>", rating: 5 },
    ]);

    expect(
      await saveReviewAction(null, form({ ...fields, rating: "3" })),
    ).toMatchObject({ ok: true, message: "Đã lưu đánh giá." });
    expect(await getProduct(slug)).toMatchObject({ ratingAvg: 3 });
  });

  it("the action refuses strangers and keeps what they typed", async () => {
    const fields = {
      productId: String(a.productId),
      path: "/p/x",
      rating: "5",
      title: "Êm",
      body: "Êm",
    };
    switchBrowser("anonymous");
    expect(await redirectOf(saveReviewAction(null, form(fields)))).toBe(
      "/login?next=%2Fp%2Fx",
    );
    const customer = await createCustomer();
    await signIn(customer);
    expect(await saveReviewAction(null, form(fields))).toMatchObject({
      ok: false,
      error: "Chỉ người đã nhận hàng mới viết được đánh giá.",
      values: { rating: "5", title: "Êm", body: "Êm" },
    });
    expect(
      await saveReviewAction(null, form({ ...fields, rating: "", body: "" })),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        rating: ["Chọn số sao từ 1 đến 5"],
        body: ["Viết vài câu về sản phẩm"],
      },
    });
    expect(nextCacheMock.updateTag).not.toHaveBeenCalled();
    expect(await reviewsOf(customer.userId)).toEqual([]);
  });
});

describe("questions", () => {
  const ask = (userId: number, question: string, now: Date, product = a) =>
    askQuestion(userId, { productId: product.productId, question }, now);
  const asked = (userId: number) =>
    scalar("SELECT COUNT(*) FROM product_questions WHERE user_id = ?", [
      userId,
    ]);

  it("takes 5 a day over all products, by the day in Vietnam", async () => {
    const { userId } = await createCustomer();
    // 23:59:59.999 on the 10th in Vietnam, then midnight.
    const evening = new Date("2026-12-10T16:59:59.999Z");
    const midnight = new Date("2026-12-10T17:00:00.000Z");
    for (let index = 0; index < 5; index += 1) {
      const product = index % 2 === 0 ? a : b;
      expect(await ask(userId, `Câu ${index}`, evening, product)).toEqual({
        ok: true,
      });
    }
    expect(await ask(userId, "Câu 6", evening)).toEqual({
      ok: false,
      reason: "too_many",
    });
    expect(await ask(userId, "Câu 6", midnight)).toEqual({ ok: true });
    expect(await asked(userId)).toBe(6);

    // The limit is per person.
    const other = await createCustomer();
    expect(await ask(other.userId, "Câu 1", evening)).toEqual({ ok: true });
  });

  it("8 questions sent at once: 5 get in", async () => {
    const { userId } = await createCustomer();
    const now = new Date("2026-12-11T03:00:00Z");
    const results = values(
      await raceFor(
        userLock(userId),
        Array.from(
          { length: 8 },
          (_, index) => () => ask(userId, `Câu ${index}`, now),
        ),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(5);
    expect(await asked(userId)).toBe(5);
  });

  it("the same question sent twice at once is one question", async () => {
    const { userId } = await createCustomer();
    const now = new Date("2026-12-11T03:00:00Z");
    const results = values(
      await raceFor(userLock(userId), [
        () => ask(userId, "Có bản bạc không?", now),
        () => ask(userId, "Có bản bạc không?", now),
      ]),
    );
    expect(results).toEqual([{ ok: true }, { ok: true }]);
    expect(await asked(userId)).toBe(1);
  });

  it("is public once answered; until then only its author sees it", async () => {
    const { userId } = await createCustomer();
    const other = await createCustomer();
    const now = new Date();
    await ask(userId, "Dây dài bao nhiêu?", now);
    const isPublic = async () =>
      (await getQuestions(a.productId)).some(
        (item) => item.question === "Dây dài bao nhiêu?",
      );
    expect(await isPublic()).toBe(false);
    expect(await listWaitingQuestions(userId, a.productId)).toMatchObject([
      { question: "Dây dài bao nhiêu?" },
    ]);
    expect(await listWaitingQuestions(userId, b.productId)).toEqual([]);
    expect(await listWaitingQuestions(other.userId, a.productId)).toEqual([]);

    await query(
      `UPDATE product_questions SET status = 'published', answer = '1,8 m',
        answered_at = NOW(3) WHERE user_id = ?`,
      [userId],
    );
    expect(await isPublic()).toBe(true);
    expect(await listWaitingQuestions(userId, a.productId)).toEqual([]);
  });

  it("the action needs an account, a product on sale and a text", async () => {
    const fields = {
      productId: String(a.productId),
      path: "/p/x",
      question: "Có bản bạc không?",
    };
    switchBrowser("anonymous");
    expect(await redirectOf(askQuestionAction(null, form(fields)))).toBe(
      "/login?next=%2Fp%2Fx",
    );
    const customer = await createCustomer();
    await signIn(customer);
    expect(
      await askQuestionAction(null, form({ ...fields, question: "  " })),
    ).toMatchObject({
      ok: false,
      fieldErrors: { question: ["Nhập câu hỏi"] },
    });
    await query("UPDATE products SET status = 'draft' WHERE id = ?", [
      a.productId,
    ]);
    try {
      expect(await askQuestionAction(null, form(fields))).toMatchObject({
        ok: false,
        error: "Sản phẩm này không còn bán.",
        values: { question: "Có bản bạc không?" },
      });
    } finally {
      await query("UPDATE products SET status = 'active' WHERE id = ?", [
        a.productId,
      ]);
    }
    expect(await asked(customer.userId)).toBe(0);

    for (let index = 0; index < 5; index += 1) {
      expect(
        await askQuestionAction(
          null,
          form({ ...fields, question: `Câu ${index}` }),
        ),
      ).toMatchObject({ ok: true });
    }
    // Yesterday's questions of a run around midnight would not count.
    await query(
      "UPDATE product_questions SET created_at = NOW(3) WHERE user_id = ?",
      [customer.userId],
    );
    expect(await askQuestionAction(null, form(fields))).toMatchObject({
      ok: false,
      error: expect.stringContaining("tối đa 5 câu hỏi"),
      values: { question: "Có bản bạc không?" },
    });
    expect(nextCacheMock.updateTag).not.toHaveBeenCalled();
  });
});

describe("points history", () => {
  it("lists the ledger of the customer, newest first", async () => {
    const customer = await createCustomer({ points: 500 });
    const other = await createCustomer({ points: 70 });
    const { code } = (
      await order(customer.userId, [[a.id, 1]], { points: 100 })
    ).order;
    const { items, total } = await listPointChanges(customer.userId);
    expect(total).toBe(2);
    expect(items).toMatchObject([
      {
        delta: -100,
        balanceAfter: 400,
        reason: "order_redeemed",
        orderCode: code,
      },
      {
        delta: 500,
        balanceAfter: 500,
        reason: "admin_adjust",
        orderCode: null,
      },
    ]);
    expect((await listPointChanges(other.userId)).items).toMatchObject([
      { delta: 70, orderCode: null },
    ]);
  });

  it("goes page by page", async () => {
    const { userId } = await createCustomer();
    await setPoints(userId, 0);
    for (let index = 1; index <= 21; index += 1) {
      await query(
        `INSERT INTO point_ledger (user_id, delta, reason, balance_after)
          VALUES (?, 1, 'admin_adjust', ?)`,
        [userId, index],
      );
    }
    const first = await listPointChanges(userId);
    expect(first).toMatchObject({ total: 21, page: 1, pageCount: 2 });
    expect(first.items).toHaveLength(20);
    const last = await listPointChanges(userId, { page: 99 });
    expect(last).toMatchObject({ page: 2 });
    expect(last.items).toMatchObject([{ balanceAfter: 1 }]);
  });
});
