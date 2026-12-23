import { createHmac } from "node:crypto";

import { NextRequest } from "next/server";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { GET as ipn } from "@/app/api/payments/vnpay/ipn/route";
import { closeDb } from "@/lib/db/client";
import { cancelOwnOrder } from "@/lib/orders/cancellation";
import {
  findMockPayment,
  settleDueOrders,
  startPayment,
} from "@/lib/orders/settlement";
import { paymentPageUrl } from "@/lib/payments/start";
import { verifyReturn } from "@/lib/payments/vnpay";

import { nextCacheMock, runAfterTasks } from "./helpers/next-request";
import { raceFor, values } from "./helpers/race";
import {
  addCoupon,
  booksOutOfBalance,
  createCustomer,
  order,
  orderRow,
  pointsOf,
  resetShop,
  setVariant,
  stockOf,
  usedCountOf,
  type TestVariant,
} from "./helpers/shop";
import { query, scalar } from "./helpers/test-db";

const SECRET = vi.hoisted(() => {
  // Real mode with a fixed secret: nothing here talks to VNPay.
  process.env.VNPAY_TMN_CODE = "KEYHAUS1";
  process.env.VNPAY_HASH_SECRET = "KEYHAUSTESTSECRET0123456789ABCDEF";
  return process.env.VNPAY_HASH_SECRET;
});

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
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  ...(await import("./helpers/next-request")).nextServerMock,
}));

// PLAN 6.11, 12.2: the IPN route with signed calls, against real MySQL.

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ROUNDS = 6;

let a: TestVariant;

type Report = {
  txnRef: string;
  amount: number;
  responseCode?: string;
  extra?: Record<string, string>;
};

/** The link VNPay's server calls, signed like VNPay signs it. */
function ipnUrl({ txnRef, amount, responseCode = "00", extra = {} }: Report) {
  const fields = {
    vnp_Amount: String(amount * 100),
    vnp_BankCode: "NCB",
    vnp_CardType: "ATM",
    vnp_OrderInfo: "Thanh toan don hang",
    vnp_PayDate: "20261223200812",
    vnp_ResponseCode: responseCode,
    vnp_TmnCode: "KEYHAUS1",
    vnp_TransactionNo: "14226112",
    vnp_TransactionStatus: responseCode === "00" ? "00" : "02",
    vnp_TxnRef: txnRef,
    ...extra,
  };
  const sorted = new URLSearchParams(
    Object.entries(fields).sort(([x], [y]) => (x < y ? -1 : 1)),
  );
  const signature = createHmac("sha512", SECRET)
    .update(sorted.toString())
    .digest("hex");
  sorted.set("vnp_SecureHash", signature);
  return new URL(`http://localhost:3000/api/payments/vnpay/ipn?${sorted}`);
}

const call = async (url: URL): Promise<{ RspCode: string; Message: string }> =>
  (await ipn(new NextRequest(url))).json();
const report = (fields: Report) => call(ipnUrl(fields));

/** A VNPay order with stock, a coupon and points in it. */
async function waitingOrder(now = new Date()) {
  const { userId } = await createCustomer({ points: 500 });
  const coupon = `T-PAY${userId}`;
  await addCoupon(coupon, { usage_limit: 5 });
  const stock = await stockOf(a.id);
  const { order: placed } = await order(
    userId,
    [[a.id, 2]],
    { paymentMethod: "vnpay", couponCode: coupon, points: 100 },
    now,
  );
  if (!placed.payment) throw new Error("no payment");
  return { userId, coupon, stock, placed, payment: placed.payment };
}
type Waiting = Awaited<ReturnType<typeof waitingOrder>>;

const attempts = (orderId: number) =>
  query<{ txn_ref: string; status: string }>(
    "SELECT txn_ref, status FROM payments WHERE order_id = ? ORDER BY id",
    [orderId],
  );
const events = async (orderId: number) =>
  (
    await query<{ step: string }>(
      `SELECT CONCAT(COALESCE(from_status, '-'), '>', to_status) AS step
        FROM order_events WHERE order_id = ? ORDER BY id`,
      [orderId],
    )
  ).map((row) => row.step);
const mailsAbout = (code: string) =>
  scalar("SELECT COUNT(*) FROM outbox_emails WHERE subject LIKE ?", [
    `%${code}%`,
  ]);

/** Stock, coupon and points as they were before the order. */
async function expectGivenBack({ userId, coupon, stock }: Waiting) {
  expect([
    await stockOf(a.id),
    await usedCountOf(coupon),
    await pointsOf(userId),
  ]).toEqual([stock, 0, 500]);
  expect(await booksOutOfBalance([], [userId])).toEqual([]);
}
/** Still taken by the order. */
async function expectKept({ userId, coupon, stock }: Waiting) {
  expect([
    await stockOf(a.id),
    await usedCountOf(coupon),
    await pointsOf(userId),
  ]).toEqual([stock - 2, 1, 400]);
}

beforeAll(async () => {
  [a] = (await resetShop()) as [TestVariant];
  await setVariant(a.id, { price: 300_000, stock: 500, weight_g: 500 });
});

beforeEach(async () => {
  await runAfterTasks();
  nextCacheMock.revalidateTag.mockClear();
});

afterAll(async () => {
  await closeDb();
  delete process.env.VNPAY_TMN_CODE;
  delete process.env.VNPAY_HASH_SECRET;
});

describe("IPN (PLAN 6.11)", () => {
  it("money received: the order goes to `pending`, once", async () => {
    const made = await waitingOrder();
    const { placed, payment } = made;
    expect(payment.provider).toBe("vnpay");
    expect(await report(payment)).toEqual({
      RspCode: "00",
      Message: "Confirm Success",
    });
    const paid = await orderRow(placed.code);
    expect(paid).toMatchObject({ status: "pending", payment_status: "paid" });
    expect(paid.paid_at).toBeInstanceOf(Date);
    expect(await mailsAbout(placed.code)).toBe(1);

    // Sent again: acknowledged, nothing changes.
    expect(await report(payment)).toMatchObject({ RspCode: "02" });
    expect(await orderRow(placed.code)).toEqual(paid);
    expect(await events(placed.id)).toEqual([
      "->pending_payment",
      "pending_payment>pending",
    ]);
    expect(await mailsAbout(placed.code)).toBe(1);
    await expectKept(made);
  });

  it("stores what is worth keeping, no card details", async () => {
    const { payment } = await waitingOrder();
    await report({ ...payment, extra: { vnp_BankTranNo: "VNP999" } });
    const [row] = await query<{ raw: unknown }>(
      "SELECT raw FROM payments WHERE txn_ref = ?",
      [payment.txnRef],
    );
    const raw: unknown =
      typeof row?.raw === "string" ? JSON.parse(row.raw) : row?.raw;
    expect(raw).toEqual({
      vnp_ResponseCode: "00",
      vnp_TransactionStatus: "00",
      vnp_TransactionNo: "14226112",
      vnp_BankCode: "NCB",
      vnp_PayDate: "20261223200812",
    });
  });

  it("the same call twice at once is handled once", async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { userId, placed, payment } = await waitingOrder();
      const answers = values(
        await raceFor(
          {
            sql: "SELECT id FROM users WHERE id = ? FOR UPDATE",
            params: [userId],
          },
          [() => report(payment), () => report(payment)],
        ),
      );
      expect(answers.map((answer) => answer.RspCode).sort()).toEqual([
        "00",
        "02",
      ]);
      expect(await events(placed.id)).toHaveLength(2);
      expect(await mailsAbout(placed.code)).toBe(1);
    }
  });

  it("refuses a wrong signature and changes nothing", async () => {
    const made = await waitingOrder();
    const before = await orderRow(made.placed.code);
    const forged = ipnUrl(made.payment);
    const signature = forged.searchParams.get("vnp_SecureHash") ?? "";
    forged.searchParams.set(
      "vnp_SecureHash",
      `${signature.slice(0, -1)}${signature.endsWith("0") ? "1" : "0"}`,
    );
    expect(await call(forged)).toEqual({
      RspCode: "97",
      Message: "Invalid signature",
    });
    // A failure turned into a success, with the signature of the failure.
    const changed = ipnUrl({ ...made.payment, responseCode: "24" });
    changed.searchParams.set("vnp_ResponseCode", "00");
    changed.searchParams.set("vnp_TransactionStatus", "00");
    expect(await call(changed)).toMatchObject({ RspCode: "97" });
    const unsigned = ipnUrl(made.payment);
    unsigned.searchParams.delete("vnp_SecureHash");
    expect(await call(unsigned)).toMatchObject({ RspCode: "97" });

    expect(await orderRow(made.placed.code)).toEqual(before);
    expect(await attempts(made.placed.id)).toMatchObject([
      { status: "pending" },
    ]);
  });

  it("refuses an amount that is not the order's", async () => {
    const made = await waitingOrder();
    const before = await orderRow(made.placed.code);
    const { txnRef, amount } = made.payment;
    for (const wrong of [amount - 1, amount + 1, 1, 0]) {
      expect(await report({ txnRef, amount: wrong })).toEqual({
        RspCode: "04",
        Message: "Invalid amount",
      });
    }
    expect(await orderRow(made.placed.code)).toEqual(before);
    expect(await attempts(made.placed.id)).toMatchObject([
      { status: "pending" },
    ]);
    // The right one still works afterwards.
    expect(await report(made.payment)).toMatchObject({ RspCode: "00" });
  });

  it("does not know other transactions, mock ones included", async () => {
    const { payment } = await waitingOrder();
    expect(
      await report({ ...payment, txnRef: "KH261223-ZZZZZ-1" }),
    ).toMatchObject({ RspCode: "01" });
    await query("UPDATE payments SET provider = 'mock' WHERE txn_ref = ?", [
      payment.txnRef,
    ]);
    expect(await report(payment)).toMatchObject({ RspCode: "01" });
  });

  it("a failed payment cancels the order and gives everything back", async () => {
    const made = await waitingOrder();
    expect(await report({ ...made.payment, responseCode: "24" })).toMatchObject(
      { RspCode: "00" },
    );
    expect(await orderRow(made.placed.code)).toMatchObject({
      status: "cancelled",
      payment_status: "failed",
      cancelled_reason: "Thanh toán VNPay không thành công.",
    });
    await expectGivenBack(made);
    // The stock is back on the product page after the response.
    expect(nextCacheMock.revalidateTag).not.toHaveBeenCalled();
    await runAfterTasks();
    expect(nextCacheMock.revalidateTag).toHaveBeenCalledWith(
      `product:${a.productId}`,
      { expire: 0 },
    );
  });
});

describe("money that comes too late", () => {
  const cases: [string, (made: Waiting) => Promise<unknown>][] = [
    [
      "after the 15 minutes",
      ({ userId }) =>
        settleDueOrders(new Date(Date.now() + 16 * MINUTE), { userId }),
    ],
    [
      "after the customer cancelled",
      ({ userId, placed }) =>
        cancelOwnOrder(userId, placed.code, "other", new Date()),
    ],
    [
      "after VNPay had reported a failure",
      ({ payment }) => report({ ...payment, responseCode: "24" }),
    ],
  ];

  it.each(cases)("%s: kept for a refund, order stays off", async (_, end) => {
    const made = await waitingOrder();
    const { placed, payment } = made;
    await end(made);
    await expectGivenBack(made);

    expect(await report(payment)).toMatchObject({ RspCode: "00" });
    expect(await orderRow(placed.code)).toMatchObject({
      status: "cancelled",
      payment_status: "paid",
    });
    expect((await orderRow(placed.code)).paid_at).toBeInstanceOf(Date);
    expect(await attempts(placed.id)).toMatchObject([{ status: "success" }]);
    expect(await events(placed.id)).toEqual([
      "->pending_payment",
      "pending_payment>cancelled",
      "cancelled>cancelled",
    ]);
    const [last] = await query<{ note: string }>(
      "SELECT note FROM order_events WHERE order_id = ? ORDER BY id DESC LIMIT 1",
      [placed.id],
    );
    expect(last?.note).toContain("Shop cần hoàn lại");
    // One mail for the cancellation, one about the refund.
    expect(await mailsAbout(placed.code)).toBe(2);
    // The stock was given back and stays available to others.
    await expectGivenBack(made);

    expect(await report(payment)).toMatchObject({ RspCode: "02" });
    expect(await events(placed.id)).toHaveLength(3);
  });

  it("past the deadline but not cancelled yet: the order still takes it", async () => {
    // Placed 20 minutes ago, nobody has read it since.
    const made = await waitingOrder(new Date(Date.now() - 20 * MINUTE));
    expect(await report(made.payment)).toMatchObject({ RspCode: "00" });
    expect(await orderRow(made.placed.code)).toMatchObject({
      status: "pending",
      payment_status: "paid",
    });
    await expectKept(made);
  });

  it("IPN against the expiry job: one of the two clean endings", async () => {
    for (let round = 0; round < ROUNDS * 2; round += 1) {
      const made = await waitingOrder(new Date(Date.now() - 20 * MINUTE));
      const { userId, placed, payment } = made;
      const lock = {
        sql: "SELECT id FROM users WHERE id = ? FOR UPDATE",
        params: [userId],
      };
      const expire = () => settleDueOrders(new Date(), { userId });
      const pay = () => report(payment);
      const results = values(
        await raceFor<unknown>(
          lock,
          round % 2 === 0 ? [expire, pay] : [pay, expire],
        ),
      );
      const answer = results[round % 2 === 0 ? 1 : 0];
      expect(answer).toMatchObject({ RspCode: "00" });
      const { status, payment_status } = await orderRow(placed.code);
      expect(payment_status).toBe("paid");
      if (status === "pending") await expectKept(made);
      else {
        expect(status).toBe("cancelled");
        await expectGivenBack(made);
      }
      // Clean up so the next round starts from the same stock.
      if (status === "pending") {
        await cancelOwnOrder(userId, placed.code, "other", new Date());
      }
    }
  });
});

describe("paying again (PLAN 6.11)", () => {
  const start = async (made: Waiting, now = new Date()) => {
    const result = await startPayment(made.userId, made.placed.code, now);
    if (!result.ok) throw new Error(result.reason);
    return result.payment;
  };

  it("opens a new attempt with the same amount and deadline", async () => {
    const made = await waitingOrder();
    const second = await start(made);
    expect(second).toEqual({
      ...made.payment,
      txnRef: `${made.placed.code}-2`,
    });
    const url = new URL(
      paymentPageUrl(second, { ip: "203.0.113.10", now: new Date() }),
    );
    expect(url.origin).toBe("https://sandbox.vnpayment.vn");
    expect(url.searchParams.get("vnp_TxnRef")).toBe(second.txnRef);
    expect(url.searchParams.get("vnp_ReturnUrl")).toContain(
      `/checkout/result?code=${made.placed.code}`,
    );
    expect(verifyReturn(url.searchParams, { hashSecret: SECRET }).valid).toBe(
      true,
    );

    expect(await report(second)).toMatchObject({ RspCode: "00" });
    expect(await orderRow(made.placed.code)).toMatchObject({
      status: "pending",
    });
  });

  it("the first attempt failing late does not cancel the second", async () => {
    const made = await waitingOrder();
    const second = await start(made);
    expect(await report({ ...made.payment, responseCode: "24" })).toMatchObject(
      { RspCode: "00" },
    );
    expect(await orderRow(made.placed.code)).toMatchObject({
      status: "pending_payment",
    });
    expect(await report(second)).toMatchObject({ RspCode: "00" });
    expect(await orderRow(made.placed.code)).toMatchObject({
      status: "pending",
    });
    await expectKept(made);
  });

  it("paid twice: the second payment is recorded for a refund", async () => {
    const made = await waitingOrder();
    const second = await start(made);
    await report(made.payment);
    expect(await report(second)).toMatchObject({ RspCode: "00" });
    expect(await orderRow(made.placed.code)).toMatchObject({
      status: "pending",
      payment_status: "paid",
    });
    expect((await attempts(made.placed.id)).map((row) => row.status)).toEqual([
      "success",
      "success",
    ]);
    const [last] = await query<{ note: string }>(
      "SELECT note FROM order_events WHERE order_id = ? ORDER BY id DESC LIMIT 1",
      [made.placed.id],
    );
    expect(last?.note).toContain("nhận thêm");
  });

  it("is refused when paid, too late, or not one's own order", async () => {
    const paid = await waitingOrder();
    await report(paid.payment);
    expect(
      await startPayment(paid.userId, paid.placed.code, new Date()),
    ).toMatchObject({ ok: false, reason: "not_waiting" });

    const late = await waitingOrder();
    expect(
      await startPayment(
        late.userId,
        late.placed.code,
        new Date(late.payment.expiresAt),
      ),
    ).toMatchObject({ ok: false, reason: "expired" });
    // Finding out is enough to cancel it.
    expect(await orderRow(late.placed.code)).toMatchObject({
      status: "cancelled",
      cancelled_reason: "Quá hạn thanh toán VNPay (15 phút).",
    });
    await expectGivenBack(late);

    const stranger = await createCustomer();
    const other = await waitingOrder();
    expect(
      await startPayment(stranger.userId, other.placed.code, new Date()),
    ).toMatchObject({ ok: false, reason: "not_found" });
    expect(await attempts(other.placed.id)).toHaveLength(1);
  });

  it("there is no mock payment while VNPay is configured", async () => {
    const { userId, payment } = await waitingOrder();
    await query("UPDATE payments SET provider = 'mock' WHERE txn_ref = ?", [
      payment.txnRef,
    ]);
    expect(
      await findMockPayment(userId, payment.txnRef, new Date()),
    ).toBeNull();
  });
});

describe("deadlines (PLAN 6.5, 6.11)", () => {
  it("cancels at 15 minutes, not a moment earlier, and once", async () => {
    const made = await waitingOrder();
    const { userId, placed, payment } = made;
    const deadline = payment.expiresAt.getTime();
    expect(
      await settleDueOrders(new Date(deadline - 1), { userId }),
    ).toMatchObject({ cancelled: 0 });
    await expectKept(made);
    const run = () => settleDueOrders(new Date(deadline), { userId });
    const results = values(
      await raceFor(
        {
          sql: "SELECT id FROM users WHERE id = ? FOR UPDATE",
          params: [userId],
        },
        [run, run],
      ),
    );
    expect(results.map((result) => result.cancelled).sort()).toEqual([0, 1]);
    expect(await orderRow(placed.code)).toMatchObject({
      status: "cancelled",
      payment_status: "failed",
    });
    expect(await attempts(placed.id)).toMatchObject([{ status: "failed" }]);
    await expectGivenBack(made);
    expect(await mailsAbout(placed.code)).toBe(1);
  });

  it("closes a delivered order after 7 days, without touching stock", async () => {
    const { userId } = await createCustomer();
    const { order: placed } = await order(userId, [[a.id, 1]]);
    const delivered = new Date("2026-12-01T03:00:00Z");
    await query(
      "UPDATE orders SET status = 'delivered', delivered_at = ? WHERE id = ?",
      [delivered, placed.id],
    );
    const stock = await stockOf(a.id);
    const due = delivered.getTime() + 7 * DAY;
    expect(await settleDueOrders(new Date(due - 1), { userId })).toMatchObject({
      completed: 0,
    });
    expect(await settleDueOrders(new Date(due), { userId })).toMatchObject({
      completed: 1,
      cancelled: 0,
    });
    expect(await orderRow(placed.code)).toMatchObject({ status: "completed" });
    expect(await events(placed.id)).toEqual([
      "->pending",
      "delivered>completed",
    ]);
    expect(await stockOf(a.id)).toBe(stock);
  });

  it("reading one's orders leaves those of others alone", async () => {
    const mine = await waitingOrder();
    const theirs = await waitingOrder();
    await settleDueOrders(new Date(Date.now() + 16 * MINUTE), {
      userId: mine.userId,
    });
    expect(await orderRow(mine.placed.code)).toMatchObject({
      status: "cancelled",
    });
    expect(await orderRow(theirs.placed.code)).toMatchObject({
      status: "pending_payment",
    });
  });
});
