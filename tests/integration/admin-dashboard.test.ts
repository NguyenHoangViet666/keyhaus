import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getDashboard } from "@/lib/data/admin/dashboard";
import {
  getAdminOrder,
  listOrders,
  readOrderFilters,
} from "@/lib/data/admin/orders";
import { getMailHealth } from "@/lib/data/admin/mail-health";
import { listReturns, readReturnFilters } from "@/lib/data/admin/returns";
import { closeDb, db } from "@/lib/db/client";
import { orders } from "@/lib/db/schema";
import { countsAsRevenue, revenueStart } from "@/lib/domain/revenue";

import { resetShop } from "./helpers/shop";
import { query, scalar } from "./helpers/test-db";

// 00:30 on 20 December in Vietnam, still the 19th in UTC.
const NOW = new Date("2026-12-19T17:30:00Z");

beforeAll(async () => {
  await resetShop();
});

afterAll(async () => {
  await closeDb();
});

describe("dashboard over the seeded shop", () => {
  it("adds up the same orders as the rule in src/lib/domain", async () => {
    const now = new Date("2026-12-20T03:00:00Z");
    const { revenue } = await getDashboard(now);
    const rows = await db.select().from(orders);
    const counted = rows.filter((order) => {
      const at = order.paidAt ?? order.deliveredAt;
      return (
        countsAsRevenue(order) &&
        at !== null &&
        at >= revenueStart(now) &&
        at <= now
      );
    });
    expect(counted.length).toBeGreaterThan(10);
    expect(revenue.month).toEqual({
      orders: counted.length,
      revenue: counted.reduce((sum, order) => sum + order.total, 0),
    });
    expect(revenue.days).toHaveLength(30);
    expect(revenue.days.at(-1)?.day).toBe("2026-12-20");
  });

  it("ranks the products by units sold", async () => {
    const { topProducts } = await getDashboard(
      new Date("2026-12-20T03:00:00Z"),
    );
    expect(topProducts).toHaveLength(10);
    const units = topProducts.map((product) => product.units);
    expect(units).toEqual(units.toSorted((a, b) => b - a));
  });

  it("lists every order and return with the units it really has", async () => {
    const unitsOf = (sql: string) =>
      query<{ code: string; units: number }>(sql).then((rows) =>
        rows.map((row) => [row.code, Number(row.units)]),
      );
    const listed: Array<[string, number]> = [];
    for (let page = 1; page <= 3; page += 1) {
      const { items } = await listOrders(readOrderFilters({}), page);
      listed.push(
        ...items.map((row): [string, number] => [row.code, row.units]),
      );
    }
    expect(listed).toHaveLength(60);
    expect(listed).toEqual(
      await unitsOf(
        `SELECT o.code, SUM(i.quantity) AS units FROM orders o
          JOIN order_items i ON i.order_id = o.id
          GROUP BY o.id ORDER BY o.placed_at DESC, o.id DESC`,
      ),
    );
    const returned = await listReturns(readReturnFilters({}), 1);
    expect(returned.items.length).toBeGreaterThan(0);
    expect(returned.items.map((row) => [row.code, row.units])).toEqual(
      await unitsOf(
        `SELECT r.code, SUM(i.quantity) AS units FROM return_requests r
          JOIN return_items i ON i.return_request_id = r.id
          GROUP BY r.id ORDER BY r.created_at DESC, r.id DESC LIMIT 20`,
      ),
    );
  });

  it("counts what waits, and the lists behind the numbers agree", async () => {
    const { waiting, latestOrders } = await getDashboard(NOW);
    const pending = await listOrders(
      readOrderFilters({ status: "pending" }),
      1,
    );
    expect(waiting.orders).toBe(pending.total);
    expect(waiting.lowStock).toBe(
      await scalar(
        `SELECT COUNT(*) FROM variants v JOIN products p ON p.id = v.product_id
          WHERE v.is_active AND p.status = 'active' AND v.stock <= 5`,
      ),
    );
    expect(latestOrders).toHaveLength(8);
  });
});

describe("mails the customers did not get", () => {
  it("counts the lost and the stuck ones, and never shows a body", async () => {
    await query("DELETE FROM outbox_emails");
    expect(await getMailHealth(NOW)).toEqual({
      failed: 0,
      waiting: 0,
      latest: [],
    });
    const mail = (to: string, status: string, createdAt: string) =>
      query(
        "INSERT INTO outbox_emails (`to`, subject, html, text, status, created_at) VALUES (?, 'Đơn hàng', 'link', 'link', ?, ?)",
        [to, status, createdAt],
      );
    await mail("lost@example.com", "failed", "2026-12-13 17:30:00.000");
    await mail("long-ago@example.com", "failed", "2026-12-12 17:29:59.999");
    await mail("stuck@example.com", "queued", "2026-12-19 16:29:59.999");
    await mail("fresh@example.com", "queued", "2026-12-19 16:30:00.000");
    await mail("sent@example.com", "sent", "2026-12-19 10:00:00.000");
    await mail("dev@example.com", "dev", "2026-12-19 10:00:00.000");

    const health = await getMailHealth(NOW);
    expect(health).toMatchObject({ failed: 1, waiting: 1 });
    expect(health.latest.map(({ to, failed }) => [to, failed])).toEqual([
      ["stuck@example.com", false],
      ["lost@example.com", true],
    ]);
    expect(JSON.stringify(health)).not.toContain("link");
  });
});

describe("revenue by day in Vietnam", () => {
  const codes: string[] = [];

  const setOrder = (index: number, fields: Record<string, unknown>) =>
    query(
      `UPDATE orders SET ${Object.keys(fields)
        .map((key) => `${key} = ?`)
        .join(", ")} WHERE code = ?`,
      [...Object.values(fields), codes[index]],
    );

  beforeAll(async () => {
    codes.push(
      ...(
        await query<{ code: string }>(
          "SELECT code FROM orders WHERE payment_method = 'vnpay' ORDER BY id LIMIT 6",
        )
      ).map((row) => row.code),
    );
    await query(
      `UPDATE orders SET status = 'cancelled', payment_status = 'unpaid',
        paid_at = NULL, delivered_at = NULL`,
    );
    const paid = (paidAt: string, total: number, status = "pending") => ({
      status,
      payment_status: "paid",
      paid_at: paidAt,
      total,
    });
    // Midnight in Vietnam is 17:00 UTC the day before.
    await setOrder(0, paid("2026-12-19 17:00:00.000", 100_000));
    await setOrder(1, paid("2026-12-19 16:59:59.999", 20_000));
    await setOrder(2, paid("2026-12-13 17:00:00.000", 3_000));
    await setOrder(3, paid("2026-12-13 16:59:59.999", 400));
    // Money for a cancelled order goes back: not revenue.
    await setOrder(4, paid("2026-12-19 17:10:00.000", 9_000_000, "cancelled"));
    // COD, delivered yesterday evening.
    await setOrder(5, {
      status: "delivered",
      payment_method: "cod",
      payment_status: "paid",
      paid_at: "2026-12-19 12:00:00.000",
      delivered_at: "2026-12-19 12:00:00.000",
      total: 50_000,
    });
  });

  it("splits days at midnight in Vietnam and leaves cancelled orders out", async () => {
    const { revenue } = await getDashboard(NOW);
    expect(revenue.today).toEqual({ revenue: 100_000, orders: 1 });
    expect(revenue.days.at(-2)).toEqual({
      day: "2026-12-19",
      revenue: 70_000,
      orders: 2,
    });
    expect(revenue.week).toEqual({ revenue: 173_000, orders: 4 });
    expect(revenue.month).toEqual({ revenue: 173_400, orders: 5 });
  });

  it("does not count money that comes in after the moment asked for", async () => {
    const { revenue } = await getDashboard(new Date("2026-12-19T16:00:00Z"));
    expect(revenue.today).toEqual({ revenue: 50_000, orders: 1 });
  });
});

describe("order list", () => {
  it("finds an order by code, phone, name and email", async () => {
    const [row] = await query<{
      code: string;
      phone: string;
      name: string;
      email: string;
    }>(
      `SELECT o.code, o.ship_phone AS phone, o.ship_name AS name, u.email
        FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id LIMIT 1`,
    );
    if (!row) throw new Error("no order");
    for (const q of [row.code, row.phone, row.name, row.email]) {
      const { total } = await listOrders(readOrderFilters({ q }), 1);
      expect(total, q).toBeGreaterThan(0);
    }
  });

  it("treats % and _ as text, and drops junk filters", async () => {
    const found = await listOrders(readOrderFilters({ q: "100%_" }), 1);
    expect(found.total).toBe(0);
    expect(
      readOrderFilters({
        status: "stolen",
        payment: "x",
        from: "2026-02-31",
        to: ["2026-12-01", "y"],
      }),
    ).toEqual({
      q: "",
      status: null,
      method: null,
      payment: null,
      from: null,
      to: "2026-12-01",
    });
  });

  it("filters by day in Vietnam, both days included", async () => {
    const [last] = await query<{ code: string; day: string }>(
      `SELECT code, DATE_FORMAT(DATE_ADD(placed_at, INTERVAL 7 HOUR), '%Y-%m-%d') AS day
        FROM orders ORDER BY placed_at DESC LIMIT 1`,
    );
    if (!last) throw new Error("no order");
    const { items } = await listOrders(
      readOrderFilters({ from: last.day, to: last.day }),
      1,
    );
    expect(items.map((item) => item.code)).toContain(last.code);
  });

  it("shows the last page for a page past the end", async () => {
    const page = await listOrders(readOrderFilters({}), 999);
    expect(page.page).toBe(page.totalPages);
    expect(page.items.length).toBeGreaterThan(0);
  });

  it("knows nothing about a code that does not exist", async () => {
    expect(await getAdminOrder("KH000000-AAAAA")).toBeNull();
  });
});
