import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { NextRequest } from "next/server";
import Papa from "papaparse";

import { GET } from "@/app/api/admin/export/orders/route";
import { adjustStockAction } from "@/lib/actions/admin/inventory";
import {
  listAuditActors,
  listAuditLog,
  readAuditFilters,
} from "@/lib/data/admin/audit-log";
import { exportOrders } from "@/lib/data/admin/order-export";
import { listOrders, readOrderFilters } from "@/lib/data/admin/orders";
import { closeDb } from "@/lib/db/client";
import { vnDayKey } from "@/lib/domain/datetime";

import { ACCOUNTS, auditOf, idOf, signInAs } from "./helpers/admin";
import { form, resetBrowsers, switchBrowser } from "./helpers/next-request";
import {
  createCustomer,
  deliver,
  order,
  resetShop,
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

let shop: TestVariant[];

beforeAll(async () => {
  shop = await resetShop();
});

beforeEach(async () => {
  resetBrowsers();
  await signInAs(ACCOUNTS.admin);
});

afterAll(closeDb);

const codesOf = async (sql: string, params: unknown[] = []) =>
  (await query<{ code: string }>(sql, params)).map((row) => row.code);

describe("audit log page", () => {
  const find = (params: Record<string, string>) =>
    listAuditLog(readAuditFilters(params), 1);

  it("shows who changed what, with the value before and after", async () => {
    const variant = shop[0];
    if (!variant) throw new Error("no variant");
    const [{ stock, sku } = { stock: 0, sku: "" }] = await query<{
      stock: number;
      sku: string;
    }>("SELECT stock, sku FROM variants WHERE id = ?", [variant.id]);
    await adjustStockAction(
      null,
      form({
        variantId: String(variant.id),
        delta: "7",
        reason: "restock",
        note: "Lô tháng 12",
      }),
    );
    // Found by the SKU, although the log only has the id.
    const page = await find({ q: sku.toLowerCase(), entity: "variant" });
    expect(page.items[0]).toMatchObject({
      action: "inventory.adjust",
      actor: { email: ACCOUNTS.admin },
      ip: "203.0.113.10",
      record: { name: sku, href: `/admin/inventory?variant=${variant.id}` },
      changes: { stock: [stock, stock + 7] },
    });
  });

  it("filters by person, kind of record, day and words in the changes", async () => {
    const admin = await idOf(ACCOUNTS.admin);
    const staff = await idOf(ACCOUNTS.staff);
    const at = (day: string) => new Date(`${day}T17:30:00.000Z`);
    // 17:30 UTC is already the next day in Vietnam.
    const rows: Array<[number, string, string, unknown, Date]> = [
      [
        admin,
        "coupon.create",
        "coupon",
        { code: [null, "TET-Ất"] },
        at("2020-03-01"),
      ],
      [
        staff,
        "review.reply",
        "review",
        { admin_reply: [null, "Cảm ơn"] },
        at("2020-03-02"),
      ],
    ];
    for (const [actorId, action, entity, changes, createdAt] of rows) {
      await query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, changes, created_at)
          VALUES (?, ?, ?, '999999', ?, ?)`,
        [actorId, action, entity, JSON.stringify(changes), createdAt],
      );
    }
    const actionsOf = async (params: Record<string, string>) =>
      (await find({ to: "2020-12-31", ...params })).items.map(
        (row) => row.action,
      );
    expect(await actionsOf({})).toEqual(["review.reply", "coupon.create"]);
    expect(await actionsOf({ by: String(admin) })).toEqual(["coupon.create"]);
    expect(await actionsOf({ entity: "review" })).toEqual(["review.reply"]);
    expect(await actionsOf({ from: "2020-03-03" })).toEqual(["review.reply"]);
    expect(await actionsOf({ to: "2020-03-02" })).toEqual(["coupon.create"]);
    expect(await actionsOf({ q: "tet-ất" })).toEqual(["coupon.create"]);
    // `%` is a character people may look for, not a wildcard.
    expect(await actionsOf({ q: "%" })).toEqual([]);
    // Junk in a link filters nothing.
    expect(await actionsOf({ by: "abc", entity: "nope" })).toHaveLength(2);
    // Deleted since, or never there: no name, no error.
    expect((await find({ to: "2020-12-31" })).items[0]?.record).toBeNull();
    expect((await listAuditActors()).map((actor) => actor.id)).toEqual(
      expect.arrayContaining([admin, staff]),
    );
  });

  it("never held a password, a hash or a token", async () => {
    expect(
      await query(
        `SELECT id FROM audit_logs WHERE LOWER(CAST(changes AS CHAR))
          REGEXP 'password|_hash|token|secret|[$]2[aby][$]'`,
      ),
    ).toEqual([]);
  });
});

describe("order export", () => {
  const download = (search = "") =>
    GET(
      new NextRequest(`http://localhost:3000/api/admin/export/orders${search}`),
    );
  const parse = (csv: string) =>
    Papa.parse<Record<string, string>>(csv, {
      header: true,
      skipEmptyLines: true,
    });
  const exported = async (params: Record<string, string>, batch?: number) => {
    let csv = "";
    for await (const piece of exportOrders(readOrderFilters(params), batch)) {
      csv += piece;
    }
    return parse(csv).data;
  };

  it("sends every order as a CSV file Excel reads as UTF-8", async () => {
    const response = await download();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="don-hang-${vnDayKey(new Date())}.csv"`,
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const { data, errors } = parse(new TextDecoder().decode(bytes));
    expect(errors).toEqual([]);
    expect(data.map((row) => row["Mã đơn"])).toEqual(
      await codesOf("SELECT code FROM orders ORDER BY placed_at DESC, id DESC"),
    );
  });

  it("has the numbers of the order", async () => {
    const [row] = await query<Record<string, string | number>>(
      `SELECT o.code, o.total, o.subtotal, o.shipping_fee AS shippingFee, u.email,
          DATE_FORMAT(o.placed_at + INTERVAL 7 HOUR, '%Y-%m-%d %H:%i') AS placed,
          (SELECT SUM(quantity) FROM order_items WHERE order_id = o.id) AS units,
          (SELECT GROUP_CONCAT(CONCAT(sku, ' x', quantity) ORDER BY id SEPARATOR '; ')
            FROM order_items WHERE order_id = o.id) AS items
        FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id LIMIT 1`,
    );
    const [line] = await exported({ q: String(row?.code) });
    expect(line).toMatchObject({
      "Mã đơn": row?.code,
      "Đặt lúc (giờ VN)": row?.placed,
      "Email khách": row?.email,
      Hàng: row?.items,
      "Số món": String(row?.units),
      "Tạm tính": String(row?.subtotal),
      "Phí giao hàng": String(row?.shippingFee),
      Tổng: String(row?.total),
    });
  });

  it("follows the filters of the list, and writes them in the audit log", async () => {
    // Seeded deliveries are completed once they are a week old (PLAN 6.5).
    const { userId } = await createCustomer();
    const placed = await order(userId, [[shop[0]?.id ?? 0, 1]]);
    if (!placed.ok) throw new Error("order failed");
    await deliver(placed.order.code, new Date());

    const params = { status: "delivered", method: "cod" };
    const list = await listOrders(readOrderFilters(params), 1);
    const entries = await auditOf(async () => {
      const response = await download("?status=delivered&method=cod&page=3");
      const { data } = parse(await response.text());
      expect(data).toHaveLength(list.total);
      expect(data.slice(0, 20).map((row) => row["Mã đơn"])).toEqual(
        list.items.map((item) => item.code),
      );
    });
    expect(list.total).toBeGreaterThan(0);
    expect(entries).toMatchObject([
      {
        actorId: await idOf(ACCOUNTS.admin),
        action: "order.export",
        entityType: "order",
        changes: { status: [null, "delivered"], method: [null, "cod"] },
      },
    ]);
    expect(await exported({ q: "KH-KHONG-CO" })).toEqual([]);
  });

  it("does not let a customer write a formula into the file", async () => {
    const { userId } = await createCustomer();
    const placed = await order(userId, [[shop[0]?.id ?? 0, 1]]);
    if (!placed.ok) throw new Error("order failed");
    const { code } = placed.order;
    await query(
      `UPDATE orders SET ship_name = '=HYPERLINK("http://evil.example","Xem")',
          ship_street = '+84 Phố, "Nối"', note = '@SUM(A1)\n-2' WHERE code = ?`,
      [code],
    );
    const [line] = await exported({ q: code });
    expect(line).toMatchObject({
      "Người nhận": `'=HYPERLINK("http://evil.example","Xem")`,
      "Địa chỉ": `'+84 Phố, "Nối"`,
      "Ghi chú của khách": "'@SUM(A1)\n-2",
    });
  });

  it("reads in batches and misses nobody, also at the same moment", async () => {
    const { userId } = await createCustomer();
    for (let i = 0; i < 5; i += 1) {
      const placed = await order(userId, [[shop[1]?.id ?? 0, 1]]);
      expect(placed.ok).toBe(true);
    }
    await query(
      "UPDATE orders SET placed_at = '2021-06-01 03:00:00' WHERE user_id = ?",
      [userId],
    );
    const params = { from: "2021-06-01", to: "2021-06-01" };
    const wanted = await codesOf(
      "SELECT code FROM orders WHERE user_id = ? ORDER BY id DESC",
      [userId],
    );
    expect(wanted).toHaveLength(5);
    // 1: a batch per order. 5: the last batch is exactly full.
    for (const batch of [1, 2, 5, 6]) {
      const rows = await exported(params, batch);
      expect(
        rows.map((row) => row["Mã đơn"]),
        `batch ${batch}`,
      ).toEqual(wanted);
    }
  });

  it("stops reading when the browser goes away", async () => {
    const response = await download();
    const reader = response.body?.getReader();
    await reader?.read();
    await reader?.cancel();
    expect((await reader?.read())?.done).toBe(true);
    // Whatever it held is free again: the next download is complete.
    const { data } = parse(await (await download()).text());
    expect(data).toHaveLength(await scalar("SELECT COUNT(*) FROM orders"));
  });

  it("sends somebody signed out to the login page", async () => {
    switchBrowser("nobody");
    await expect(download()).rejects.toMatchObject({
      url: expect.stringContaining("/login?next="),
    });
  });
});
