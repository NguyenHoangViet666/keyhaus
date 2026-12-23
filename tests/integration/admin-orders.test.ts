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
  changeTrackingAction,
  markRefundedAction,
  moveOrderAction,
  moveReturnAction,
} from "@/lib/actions/admin/orders";
import { moveOrder, markPaymentRefunded } from "@/lib/admin/orders";
import { moveReturn } from "@/lib/admin/returns";
import { requestReturn } from "@/lib/after-sales/returns";
import type { AdminActor } from "@/lib/audit";
import { getAdminOrder } from "@/lib/data/admin/orders";
import { listReturns } from "@/lib/data/after-sales";
import { getAdminReturn } from "@/lib/data/admin/returns";
import { getDashboard } from "@/lib/data/admin/dashboard";
import { listOrders, readOrderFilters } from "@/lib/data/admin/orders";
import { closeDb } from "@/lib/db/client";
import { formatVnd } from "@/lib/domain/money";
import { settlePayment } from "@/lib/orders/settlement";

import {
  ACCOUNTS,
  actorFor,
  auditOf,
  lastMailId,
  mailsSince,
  signInAs,
} from "./helpers/admin";
import { form, nextCacheMock, resetBrowsers } from "./helpers/next-request";
import { raceFor } from "./helpers/race";
import {
  addCoupon,
  addFlashSale,
  booksOutOfBalance,
  createCustomer,
  order,
  orderRow,
  pointsOf,
  resetShop,
  setVariant,
  soldOf,
  stockOf,
  usedCountOf,
  type TestVariant,
} from "./helpers/shop";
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

// PLAN Phase 8: what staff do with orders and returns, on real MySQL.

let a: TestVariant;
let b: TestVariant;
let staff: AdminActor;

async function setStock(id: number, stock: number) {
  await setVariant(id, { stock });
  await query(
    `INSERT INTO inventory_movements (variant_id, delta, reason, stock_after)
      VALUES (?, 0, 'adjustment', ?)`,
    [id, stock],
  );
}

beforeAll(async () => {
  [a, b] = (await resetShop()) as [TestVariant, TestVariant];
  staff = await actorFor("staff");
});

beforeEach(async () => {
  resetBrowsers();
  await signInAs(ACCOUNTS.staff);
  nextCacheMock.updateTag.mockClear();
  await query("UPDATE flash_sales SET is_active = 0");
  for (const variant of [a, b]) {
    await setVariant(variant.id, {
      price: 300_000,
      compare_at_price: null,
      weight_g: 500,
      is_active: 1,
    });
    await setStock(variant.id, 50);
  }
});

afterAll(closeDb);

const move = (code: string, to: string, extra: Record<string, string> = {}) =>
  moveOrderAction(null, form({ code, to, ...extra }));

async function mustMove(...args: Parameters<typeof move>) {
  const result = await move(...args);
  if (!result.ok) throw new Error(result.error);
}

/** An order somebody received a moment ago. */
async function deliveredOrder(
  userId: number,
  lines: ReadonlyArray<readonly [number, number]>,
  choice: Parameters<typeof order>[2] = {},
) {
  const { order: placed } = await order(userId, lines, choice);
  await mustMove(placed.code, "confirmed");
  await mustMove(placed.code, "shipping", { trackingCode: "T1" });
  await mustMove(placed.code, "delivered");
  return placed;
}

describe("the life of an order", () => {
  it("goes from confirmed to delivered, with mails, events and an audit trail", async () => {
    const { userId, email } = await createCustomer({ points: 0 });
    const { order: placed } = await order(userId, [[a.id, 2]]);
    const soldBefore = await scalar(
      "SELECT sold_count FROM products WHERE id = ?",
      [a.productId],
    );
    const mailId = await lastMailId();

    const entries = await auditOf(async () => {
      await mustMove(placed.code, "confirmed");
      await mustMove(placed.code, "shipping", {
        trackingCode: "GHN-123",
        carrier: "Giao Nhanh",
      });
      await mustMove(placed.code, "delivered");
    });

    const row = await orderRow(placed.code);
    expect(row).toMatchObject({
      status: "delivered",
      payment_status: "paid",
      tracking_code: "GHN-123",
      carrier: "Giao Nhanh",
    });
    for (const column of [
      "confirmed_at",
      "shipped_at",
      "delivered_at",
      "paid_at",
    ]) {
      expect(row[column], column).toBeInstanceOf(Date);
    }
    // 600.000 for goods, one point per 10.000.
    expect(await pointsOf(userId)).toBe(60);
    expect(
      await scalar("SELECT sold_count FROM products WHERE id = ?", [
        a.productId,
      ]),
    ).toBe(soldBefore + 2);
    expect(await booksOutOfBalance([a.id], [userId])).toEqual([]);

    const mails = await mailsSince(mailId);
    expect(mails.map((mail) => [mail.to, mail.subject])).toEqual([
      [email, `Shop đã xác nhận đơn ${placed.code}`],
      [email, `Đơn ${placed.code} đang trên đường giao`],
      [email, `Đơn ${placed.code} đã giao`],
    ]);
    expect(mails[1]?.text).toContain("GHN-123");
    expect(mails[2]?.text).toContain("60 điểm");

    const entityId = String(row.id);
    expect(entries).toEqual([
      expect.objectContaining({
        actorId: staff.id,
        action: "order.status_change",
        entityType: "order",
        entityId,
        ip: "203.0.113.10",
        changes: { status: ["pending", "confirmed"] },
      }),
      expect.objectContaining({
        changes: {
          status: ["confirmed", "shipping"],
          tracking_code: [null, "GHN-123"],
          carrier: [null, "Giao Nhanh"],
        },
      }),
      expect.objectContaining({
        changes: {
          status: ["shipping", "delivered"],
          payment_status: ["unpaid", "paid"],
        },
      }),
    ]);
    const detail = await getAdminOrder(placed.code);
    expect(detail?.events.map((event) => event.to)).toEqual([
      "pending",
      "confirmed",
      "shipping",
      "delivered",
    ]);

    await mustMove(placed.code, "completed");
    expect((await orderRow(placed.code)).status).toBe("completed");
  });

  it("asks for a tracking code and refuses steps that skip one", async () => {
    const { userId } = await createCustomer();
    const { order: placed } = await order(userId, [[a.id, 1]]);
    expect(await move(placed.code, "shipping", { trackingCode: "X1" })).toEqual(
      expect.objectContaining({
        ok: false,
        error: expect.stringContaining("Chờ xác nhận"),
      }),
    );
    await mustMove(placed.code, "confirmed");
    const missing = await move(placed.code, "shipping", { trackingCode: " " });
    expect(missing).toMatchObject({
      ok: false,
      fieldErrors: { trackingCode: ["Nhập mã vận đơn"] },
    });
    expect(await move(placed.code, "pending")).toMatchObject({ ok: false });
    expect(await move("KH000000-AAAAA", "confirmed")).toMatchObject({
      ok: false,
    });
    expect((await orderRow(placed.code)).status).toBe("confirmed");
  });

  it("corrects a tracking code only while the parcel travels", async () => {
    const { userId } = await createCustomer();
    const { order: placed } = await order(userId, [[a.id, 1]]);
    const change = (trackingCode: string) =>
      changeTrackingAction(
        null,
        form({ code: placed.code, trackingCode, carrier: "" }),
      );
    expect(await change("NEW-1")).toMatchObject({ ok: false });
    await mustMove(placed.code, "confirmed");
    await mustMove(placed.code, "shipping", { trackingCode: "OLD-1" });
    const entries = await auditOf(() => change("NEW-1"));
    expect(entries).toEqual([
      expect.objectContaining({
        action: "order.tracking_change",
        changes: { tracking_code: ["OLD-1", "NEW-1"] },
      }),
    ]);
    expect((await orderRow(placed.code)).tracking_code).toBe("NEW-1");
  });

  it("needs a reason to cancel a confirmed order, then gives everything back", async () => {
    const { userId } = await createCustomer({ points: 500 });
    await addCoupon("ADM-CANCEL", { value: 10, max_discount: 50_000 });
    const flash = await addFlashSale(a.id, { salePrice: 200_000, quota: 10 });
    const { order: placed } = await order(
      userId,
      [
        [a.id, 2],
        [b.id, 1],
      ],
      { couponCode: "ADM-CANCEL", points: 100 },
    );
    expect(await stockOf(a.id)).toBe(48);
    expect(await pointsOf(userId)).toBe(400);
    await mustMove(placed.code, "confirmed");
    expect(await move(placed.code, "cancelled")).toMatchObject({
      ok: false,
      fieldErrors: { reason: [expect.stringContaining("lý do")] },
    });

    const mailId = await lastMailId();
    const entries = await auditOf(() =>
      mustMove(placed.code, "cancelled", {
        reason: "Hàng bị lỗi khi đóng gói",
      }),
    );
    expect(await stockOf(a.id)).toBe(50);
    expect(await stockOf(b.id)).toBe(50);
    expect(await soldOf(flash)).toBe(0);
    expect(await usedCountOf("ADM-CANCEL")).toBe(0);
    expect(await pointsOf(userId)).toBe(500);
    expect(await booksOutOfBalance([a.id, b.id], [userId])).toEqual([]);
    expect(entries[0]?.changes).toEqual({
      status: ["confirmed", "cancelled"],
      cancelled_reason: [null, "Hàng bị lỗi khi đóng gói"],
    });
    const [mail] = await mailsSince(mailId);
    expect(mail?.text).toContain("Hàng bị lỗi khi đóng gói");
    // Stock came back: both product pages are refreshed.
    expect(nextCacheMock.updateTag.mock.calls.flat()).toEqual(
      expect.arrayContaining([
        `product:${a.productId}`,
        `product:${b.productId}`,
      ]),
    );
  });

  it("needs a reason to cancel an order that is on its way", async () => {
    const { userId } = await createCustomer();
    const { order: placed } = await order(userId, [[a.id, 1]]);
    await mustMove(placed.code, "confirmed");
    await mustMove(placed.code, "shipping", { trackingCode: "T1" });
    expect(await move(placed.code, "cancelled", { reason: " " })).toMatchObject(
      {
        ok: false,
        fieldErrors: { reason: [expect.stringContaining("lý do")] },
      },
    );
    expect((await orderRow(placed.code)).status).toBe("shipping");
    await mustMove(placed.code, "cancelled", {
      reason: "Gọi khách ba lần không được",
    });
    expect(await orderRow(placed.code)).toMatchObject({
      status: "cancelled",
      cancelled_reason: "Gọi khách ba lần không được",
    });
    expect(await stockOf(a.id)).toBe(50);
  });

  it("delivers once when two people press the button together", async () => {
    const { userId } = await createCustomer();
    const { order: placed } = await order(userId, [[a.id, 2]]);
    await mustMove(placed.code, "confirmed");
    await mustMove(placed.code, "shipping", { trackingCode: "T1" });
    const deliver = () =>
      moveOrder(
        staff,
        {
          code: placed.code,
          to: "delivered",
          trackingCode: null,
          carrier: null,
          reason: null,
        },
        new Date(),
      );
    const results = await raceFor(
      { sql: "SELECT id FROM users WHERE id = ? FOR UPDATE", params: [userId] },
      [deliver, deliver, deliver],
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await pointsOf(userId)).toBe(60);
    expect(await booksOutOfBalance([a.id], [userId])).toEqual([]);
  });

  it("writes nothing when a step is refused", async () => {
    const { userId } = await createCustomer();
    const { order: placed } = await order(userId, [[a.id, 1]]);
    const mailId = await lastMailId();
    const entries = await auditOf(() => move(placed.code, "delivered"));
    expect(entries).toEqual([]);
    expect(await mailsSince(mailId)).toEqual([]);
  });
});

describe("money that has to go back", () => {
  const pay = async (code: string, attempt: number, now = new Date()) => {
    const amount = Number((await orderRow(code)).total);
    return settlePayment(
      {
        txnRef: `${code}-${attempt}`,
        provider: "mock",
        amount,
        success: true,
        summary: {},
      },
      now,
    );
  };

  const payments = (code: string) =>
    query<{ id: number; refunded_at: Date | null }>(
      `SELECT p.id, p.refunded_at FROM payments p
        JOIN orders o ON o.id = p.order_id WHERE o.code = ? ORDER BY p.id`,
      [code],
    );

  const refund = (code: string, paymentId: number) =>
    markRefundedAction(null, form({ code, paymentId: String(paymentId) }));

  const listed = async (code: string) => {
    const { items } = await listOrders(
      readOrderFilters({ payment: "refund_due", q: code }),
      1,
    );
    // The list without the filter marks the same orders.
    const all = await listOrders(readOrderFilters({ q: code }), 1);
    expect(all.items.map((row) => row.refundDue)).toEqual([items.length === 1]);
    return items.length === 1;
  };

  it("shows a paid order that was cancelled until it is marked", async () => {
    const { userId } = await createCustomer();
    const { order: placed } = await order(userId, [[a.id, 1]], {
      paymentMethod: "vnpay",
    });
    await pay(placed.code, 1);
    expect(await listed(placed.code)).toBe(false);
    const waiting = (await getDashboard(new Date())).waiting.refunds;
    await mustMove(placed.code, "cancelled");
    expect(await listed(placed.code)).toBe(true);
    expect((await getDashboard(new Date())).waiting.refunds).toBe(waiting + 1);

    const [payment] = await payments(placed.code);
    if (!payment) throw new Error("no payment");
    const mailId = await lastMailId();
    const entries = await auditOf(async () => {
      expect(await refund(placed.code, payment.id)).toMatchObject({ ok: true });
    });
    expect(entries[0]).toMatchObject({
      action: "order.refund",
      changes: { payment_status: ["paid", "refunded"] },
    });
    expect((await orderRow(placed.code)).payment_status).toBe("refunded");
    expect((await mailsSince(mailId))[0]?.subject).toContain("Đã hoàn");
    expect(await listed(placed.code)).toBe(false);
    const detail = await getAdminOrder(placed.code);
    expect(detail?.payments[0]).toMatchObject({
      refundDue: false,
      refundedBy: expect.any(String),
    });
    // Once is enough.
    expect(await refund(placed.code, payment.id)).toMatchObject({ ok: false });
  });

  it("offers only the second payment of an order that goes on", async () => {
    const { userId } = await createCustomer();
    const { order: placed } = await order(userId, [[a.id, 1]], {
      paymentMethod: "vnpay",
    });
    await query(
      `INSERT INTO payments (order_id, provider, txn_ref, amount)
        SELECT id, 'mock', CONCAT(code, '-2'), total FROM orders WHERE code = ?`,
      [placed.code],
    );
    // The second attempt is paid first, then the first one after all.
    await pay(placed.code, 2, new Date(Date.now() - 60_000));
    await pay(placed.code, 1);
    const detail = await getAdminOrder(placed.code);
    expect(detail?.payments.map((row) => [row.txnRef, row.refundDue])).toEqual([
      [`${placed.code}-1`, true],
      [`${placed.code}-2`, false],
    ]);
    const [first, second] = await payments(placed.code);
    if (!first || !second) throw new Error("two payments expected");
    expect(await refund(placed.code, second.id)).toMatchObject({ ok: false });
    expect(await refund(placed.code, first.id)).toMatchObject({ ok: true });
    expect((await orderRow(placed.code)).payment_status).toBe("paid");
    expect(await listed(placed.code)).toBe(false);

    // Cancelled afterwards: now the other one has to go back as well.
    await mustMove(placed.code, "cancelled");
    expect(await listed(placed.code)).toBe(true);
    await refund(placed.code, second.id);
    expect((await orderRow(placed.code)).payment_status).toBe("refunded");
  });

  it("marks once when two people do it together", async () => {
    const { userId } = await createCustomer();
    const { order: placed } = await order(userId, [[a.id, 1]], {
      paymentMethod: "vnpay",
    });
    await pay(placed.code, 1);
    await mustMove(placed.code, "cancelled");
    const [payment] = await payments(placed.code);
    const mark = () =>
      markPaymentRefunded(
        staff,
        { code: placed.code, paymentId: payment?.id ?? 0 },
        new Date(),
      );
    const results = await raceFor(
      { sql: "SELECT id FROM users WHERE id = ? FOR UPDATE", params: [userId] },
      [mark, mark],
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("returns", () => {
  const step = (code: string, to: string, extra: Record<string, string> = {}) =>
    moveReturnAction(null, form({ code, to, ...extra }));

  async function mustStep(...args: Parameters<typeof step>) {
    const result = await step(...args);
    if (!result.ok) throw new Error(result.error);
  }

  async function askReturn(
    userId: number,
    orderCode: string,
    quantity: number,
  ) {
    const itemId = await scalar(
      `SELECT MIN(i.id) FROM order_items i JOIN orders o ON o.id = i.order_id
        WHERE o.code = ?`,
      [orderCode],
    );
    const result = await requestReturn(
      userId,
      {
        code: orderCode,
        items: [{ orderItemId: itemId, quantity }],
        reason: "defective",
        note: null,
      },
      new Date(),
    );
    if (!result.ok) throw new Error(result.reason);
    return result.code;
  }

  it("goes from request to refund: stock, points, money, a mail per step", async () => {
    const { userId } = await createCustomer();
    const placed = await deliveredOrder(userId, [[a.id, 3]]);
    expect(await pointsOf(userId)).toBe(90);
    const code = await askReturn(userId, placed.code, 1);
    expect(await stockOf(a.id)).toBe(47);
    const mailId = await lastMailId();

    const entries = await auditOf(async () => {
      await mustStep(code, "approved", { note: "Gửi về 12 Phố Nối" });
      // The customer reads it on their own page too, not only in the mail.
      expect((await listReturns(userId)).items[0]).toMatchObject({
        status: "approved",
        instructions: "Gửi về 12 Phố Nối",
      });
      await mustStep(code, "received");
      expect(await stockOf(a.id)).toBe(48);
      const detail = await getAdminReturn(code);
      expect(detail?.refund).toEqual({
        proposed: 300_000,
        limit: Number((await orderRow(placed.code)).total),
        before: 0,
      });
      await mustStep(code, "refunded", { amount: "300.000" });
    });

    // A third of the goods: a third of the 90 points.
    expect(await pointsOf(userId)).toBe(60);
    expect(await booksOutOfBalance([a.id], [userId])).toEqual([]);
    expect((await orderRow(placed.code)).payment_status).toBe("paid");
    const [movement] = await query<{ reason: string; ref_type: string }>(
      "SELECT reason, ref_type FROM inventory_movements WHERE variant_id = ? ORDER BY id DESC LIMIT 1",
      [a.id],
    );
    expect(movement).toEqual({ reason: "return", ref_type: "return_request" });
    expect((await mailsSince(mailId)).map((mail) => mail.subject)).toEqual([
      `Yêu cầu đổi trả ${code} đã được duyệt`,
      `Shop đã nhận hàng trả ${code}`,
      `Đã hoàn 300.000₫ cho yêu cầu ${code}`,
    ]);
    expect(entries.map((entry) => entry.changes)).toEqual([
      {
        status: ["requested", "approved"],
        admin_note: [null, "Gửi về 12 Phố Nối"],
      },
      { status: ["approved", "received"] },
      {
        status: ["received", "refunded"],
        refund_amount: [null, 300_000],
        customer_points: [90, 60],
      },
    ]);
    expect(await getAdminReturn(code)).toMatchObject({
      status: "refunded",
      refundAmount: 300_000,
      resolvedBy: expect.any(String),
    });
  });

  it("never pays back more than the order, over several requests", async () => {
    const { userId } = await createCustomer();
    const placed = await deliveredOrder(userId, [[a.id, 2]]);
    const total = Number((await orderRow(placed.code)).total);
    const first = await askReturn(userId, placed.code, 1);
    const second = await askReturn(userId, placed.code, 1);
    for (const code of [first, second]) {
      await mustStep(code, "approved");
      await mustStep(code, "received");
    }
    expect(
      await step(first, "refunded", { amount: String(total + 1) }),
    ).toMatchObject({
      ok: false,
      fieldErrors: { amount: [expect.any(String)] },
    });
    await mustStep(first, "refunded", { amount: "400000" });
    expect(
      await step(second, "refunded", { amount: String(total - 400_000 + 1) }),
    ).toMatchObject({ ok: false });
    await mustStep(second, "refunded", { amount: String(total - 400_000) });
    expect((await orderRow(placed.code)).payment_status).toBe("refunded");
    // All 60 points of the order are gone, not one more.
    expect(await pointsOf(userId)).toBe(0);
    expect(await booksOutOfBalance([a.id], [userId])).toEqual([]);
  });

  it("closes a request with 0₫ when the whole order is already paid back", async () => {
    const { userId } = await createCustomer();
    const placed = await deliveredOrder(userId, [[a.id, 2]]);
    const total = Number((await orderRow(placed.code)).total);
    const first = await askReturn(userId, placed.code, 1);
    const second = await askReturn(userId, placed.code, 1);
    for (const code of [first, second]) {
      await mustStep(code, "approved");
      await mustStep(code, "received");
    }
    // Not while there is money left to give back.
    expect(await step(first, "refunded", { amount: "0" })).toMatchObject({
      ok: false,
      fieldErrors: { amount: [expect.any(String)] },
    });
    await mustStep(first, "refunded", { amount: String(total) });
    expect((await getAdminReturn(second))?.refund).toEqual({
      proposed: 0,
      limit: 0,
      before: total,
    });

    const waiting = (await getDashboard(new Date())).waiting.returns;
    const mailId = await lastMailId();
    expect(await step(second, "refunded", { amount: "1" })).toMatchObject({
      ok: false,
    });
    await mustStep(second, "refunded", { amount: "0" });
    expect(await getAdminReturn(second)).toMatchObject({
      status: "refunded",
      refundAmount: 0,
      resolvedBy: expect.any(String),
    });
    expect((await getDashboard(new Date())).waiting.returns).toBe(waiting - 1);

    // No money, no points, and a mail that does not talk of a transfer.
    expect((await orderRow(placed.code)).payment_status).toBe("refunded");
    expect(await pointsOf(userId)).toBe(0);
    expect(await booksOutOfBalance([a.id], [userId])).toEqual([]);
    const [mail] = await mailsSince(mailId);
    expect(mail?.subject).toBe(`Đã xử lý xong yêu cầu đổi trả ${second}`);
    expect(mail?.text).toContain(`đã được hoàn đủ ${formatVnd(total)}`);
    expect(mail?.text).not.toContain(" 0₫");
    const [event] = await query<{ note: string }>(
      `SELECT e.note FROM order_events e JOIN orders o ON o.id = e.order_id
        WHERE o.code = ? ORDER BY e.id DESC LIMIT 1`,
      [placed.code],
    );
    expect(event?.note).toBe(
      `Shop đã nhận hàng trả ${second}, không còn khoản nào phải hoàn`,
    );
  });

  it("closes a request with 0₫ for goods that cost the customer nothing", async () => {
    const { userId } = await createCustomer({ provinceCode: "HCM" });
    await addCoupon("ADM-FREE", {
      type: "fixed",
      value: 300_000,
      max_discount: null,
    });
    const placed = await deliveredOrder(userId, [[a.id, 1]], {
      couponCode: "ADM-FREE",
    });
    // Only the delivery was paid.
    const total = Number((await orderRow(placed.code)).total);
    expect(total).toBeGreaterThan(0);
    const code = await askReturn(userId, placed.code, 1);
    await mustStep(code, "approved");
    await mustStep(code, "received");
    expect((await getAdminReturn(code))?.refund).toEqual({
      proposed: 0,
      limit: total,
      before: 0,
    });
    await mustStep(code, "refunded", { amount: "0" });
    // The delivery stays paid.
    expect((await orderRow(placed.code)).payment_status).toBe("paid");
  });

  it("takes back only the points that are left", async () => {
    const { userId } = await createCustomer();
    const placed = await deliveredOrder(userId, [[a.id, 2]]);
    const code = await askReturn(userId, placed.code, 2);
    await mustStep(code, "approved");
    await mustStep(code, "received");
    await query("UPDATE users SET points_balance = 10 WHERE id = ?", [userId]);
    await query(
      `INSERT INTO point_ledger (user_id, delta, reason, balance_after)
        VALUES (?, -50, 'admin_adjust', 10)`,
      [userId],
    );
    await mustStep(code, "refunded", { amount: "600000" });
    expect(await pointsOf(userId)).toBe(0);
    const [entry] = await query<{ note: string; delta: number }>(
      "SELECT note, delta FROM point_ledger WHERE user_id = ? ORDER BY id DESC LIMIT 1",
      [userId],
    );
    expect(entry?.delta).toBe(-10);
    expect(entry?.note).toContain("thiếu 50 điểm");
  });

  it("refuses with a reason the customer can read, and never after that", async () => {
    const { userId } = await createCustomer();
    const placed = await deliveredOrder(userId, [[a.id, 1]]);
    const code = await askReturn(userId, placed.code, 1);
    expect(await step(code, "rejected", { reason: "  " })).toMatchObject({
      ok: false,
      fieldErrors: { reason: ["Nhập lý do từ chối"] },
    });
    const mailId = await lastMailId();
    await mustStep(code, "rejected", { reason: "Hàng đã bị cắt dây" });
    expect((await mailsSince(mailId))[0]?.text).toContain("Hàng đã bị cắt dây");
    for (const to of ["approved", "received"]) {
      expect(await step(code, to)).toMatchObject({ ok: false });
    }
    expect(await step(code, "refunded", { amount: "1000" })).toMatchObject({
      ok: false,
    });
  });

  it("puts goods back on the shelf once when two people press together", async () => {
    const { userId } = await createCustomer();
    const placed = await deliveredOrder(userId, [[a.id, 2]]);
    const code = await askReturn(userId, placed.code, 2);
    await mustStep(code, "approved");
    const receive = () =>
      moveReturn(staff, { code, to: "received" }, new Date());
    const results = await raceFor(
      { sql: "SELECT id FROM users WHERE id = ? FOR UPDATE", params: [userId] },
      [receive, receive, receive],
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(a.id)).toBe(50);
    expect(await booksOutOfBalance([a.id], [userId])).toEqual([]);
  });

  it("tells people who wait for the product when returned goods arrive", async () => {
    const { userId } = await createCustomer();
    const placed = await deliveredOrder(userId, [[b.id, 1]]);
    const code = await askReturn(userId, placed.code, 1);
    await mustStep(code, "approved");
    await setStock(b.id, 0);
    await query(
      "INSERT INTO stock_subscriptions (variant_id, email) VALUES (?, 'cho-hang@example.com')",
      [b.id],
    );
    const mailId = await lastMailId();
    await mustStep(code, "received");
    const mails = await mailsSince(mailId);
    expect(mails.map((mail) => mail.to)).toContain("cho-hang@example.com");
    expect(
      await scalar(
        "SELECT COUNT(*) FROM stock_subscriptions WHERE email = 'cho-hang@example.com' AND notified_at IS NULL",
      ),
    ).toBe(0);
  });
});
