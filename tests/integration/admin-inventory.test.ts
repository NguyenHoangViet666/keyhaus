import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { adjustStockAction } from "@/lib/actions/admin/inventory";
import {
  getStockRow,
  listMovements,
  listStock,
  readInventoryFilters,
} from "@/lib/data/admin/inventory";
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
import {
  booksOutOfBalance,
  createCustomer,
  order,
  resetShop,
  stockOf,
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

// PLAN 6.7: stock by hand. Staff may do this.

let shop: TestVariant[];
let next = 0;
const takeVariant = (): TestVariant => {
  const variant = shop[next++];
  if (!variant) throw new Error("the test shop is out of variants");
  return variant;
};

beforeAll(async () => {
  shop = await resetShop();
});

beforeEach(async () => {
  resetBrowsers();
  await signInAs(ACCOUNTS.staff);
  nextCacheMock.updateTag.mockClear();
});

afterAll(closeDb);

const adjust = (
  id: number,
  delta: string,
  { reason = "restock", note = "" } = {},
) =>
  adjustStockAction(null, form({ variantId: String(id), delta, reason, note }));

/** Empties the shelf the honest way, so that the books still balance. */
async function sellOut(id: number) {
  await adjust(id, `-${await stockOf(id)}`, {
    reason: "adjustment",
    note: "Dọn kho",
  });
}

describe("adjusting stock", () => {
  it("writes the ledger, the audit log and refreshes the product", async () => {
    const variant = takeVariant();
    const before = await stockOf(variant.id);
    const entries = await auditOf(async () => {
      expect(
        await adjust(variant.id, "+12", { note: "Lô tháng 12" }),
      ).toMatchObject({ ok: true });
    });
    expect(await stockOf(variant.id)).toBe(before + 12);
    expect(await booksOutOfBalance([variant.id], [])).toEqual([]);
    expect((await listMovements(variant.id, 1)).items[0]).toMatchObject({
      delta: 12,
      stockAfter: before + 12,
      reason: "restock",
      note: "Lô tháng 12",
      source: null,
      actor: expect.any(String),
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      actorId: await idOf(ACCOUNTS.staff),
      action: "inventory.adjust",
      entityType: "variant",
      entityId: String(variant.id),
      changes: { stock: [before, before + 12], note: [null, "Lô tháng 12"] },
    });
    expect(nextCacheMock.updateTag).toHaveBeenCalledWith(
      `product:${variant.productId}`,
    );
  });

  it("refuses what makes no sense, on the field it is about", async () => {
    const variant = takeVariant();
    const before = await stockOf(variant.id);
    const adjustment = { reason: "adjustment", note: "Kiểm kho" };
    for (const [delta, options, field] of [
      ["0", {}, "delta"],
      ["1,5", {}, "delta"],
      ["-3", {}, "delta"],
      ["5", { reason: "order" }, "reason"],
      ["5", { reason: "adjustment" }, "note"],
      [`-${before + 1}`, adjustment, "delta"],
      ["100000", adjustment, "delta"],
    ] as const) {
      expect(await adjust(variant.id, delta, options), delta).toMatchObject({
        ok: false,
        fieldErrors: { [field]: [expect.any(String)] },
      });
    }
    expect(await adjust(999_999, "1")).toMatchObject({ ok: false });
    expect(await stockOf(variant.id)).toBe(before);
  });

  it("mails everybody who waited, once, when stock comes back", async () => {
    const variant = takeVariant();
    await sellOut(variant.id);
    // The seed has customers waiting too.
    await query("DELETE FROM stock_subscriptions");
    for (const email of ["a@example.com", "b@example.com"]) {
      await query(
        "INSERT INTO stock_subscriptions (variant_id, email) VALUES (?, ?)",
        [variant.id, email],
      );
    }
    expect((await getStockRow(variant.id))?.waiting).toBe(2);
    const mailId = await lastMailId();
    expect(await adjust(variant.id, "3")).toMatchObject({
      ok: true,
      message: expect.stringContaining("2 khách"),
    });
    const mails = await mailsSince(mailId);
    expect(mails.map((mail) => mail.to).sort()).toEqual([
      "a@example.com",
      "b@example.com",
    ]);
    // More stock later, or out and in again: they already know.
    await adjust(variant.id, "3");
    await sellOut(variant.id);
    await adjust(variant.id, "3");
    expect(await mailsSince(mailId)).toHaveLength(2);
    expect((await getStockRow(variant.id))?.waiting).toBe(0);
  });

  it("adds up with orders and other adjustments at the same moment", async () => {
    const variant = takeVariant();
    const before = await stockOf(variant.id);
    const { userId } = await createCustomer();
    const results = await Promise.all([
      adjust(variant.id, "5"),
      adjust(variant.id, "7"),
      order(userId, [[variant.id, 2]]),
      adjust(variant.id, "-1", { reason: "adjustment", note: "Hỏng" }),
    ]);
    expect(results.every(Boolean)).toBe(true);
    expect(await stockOf(variant.id)).toBe(before + 5 + 7 - 2 - 1);
    expect(await booksOutOfBalance([variant.id], [])).toEqual([]);
  });
});

describe("the stock list", () => {
  it("finds by name without accents and by SKU, and filters by level", async () => {
    const variant = takeVariant();
    const [row] = await query<{ sku: string; name: string }>(
      `SELECT v.sku, p.name FROM variants v JOIN products p ON p.id = v.product_id
        WHERE v.id = ?`,
      [variant.id],
    );
    const find = async (params: Record<string, string>) =>
      (await listStock(readInventoryFilters(params), 1)).items.map(
        (item) => item.id,
      );
    expect(await find({ q: row?.sku.toLowerCase() ?? "" })).toEqual([
      variant.id,
    ]);
    expect(await find({ q: (row?.name ?? "").toUpperCase() })).toContain(
      variant.id,
    );
    await sellOut(variant.id);
    const sku = row?.sku ?? "";
    expect(await find({ q: sku, stock: "low" })).toEqual([variant.id]);
    expect(await find({ q: sku, stock: "out" })).toEqual([variant.id]);
    expect(await find({ q: sku, stock: "in" })).toEqual([]);
    await query("UPDATE variants SET is_active = 0 WHERE id = ?", [variant.id]);
    expect(await find({ q: sku, stock: "low" })).toEqual([]);
    expect(await find({ q: sku, selling: "no" })).toEqual([variant.id]);
    // "%" is a character like any other.
    expect(await find({ q: "%%" })).toEqual([]);
  });

  it("links a movement to its order", async () => {
    const variant = takeVariant();
    const { userId } = await createCustomer();
    await order(userId, [[variant.id, 1]]);
    const code = (
      await query<{ code: string }>(
        "SELECT code FROM orders WHERE user_id = ?",
        [userId],
      )
    )[0]?.code;
    expect((await listMovements(variant.id, 1)).items[0]).toMatchObject({
      delta: -1,
      reason: "order",
      source: { code, href: `/admin/orders/${code}` },
    });
    expect(
      await scalar(
        "SELECT COUNT(*) FROM inventory_movements WHERE variant_id = ?",
        [variant.id],
      ),
    ).toBe((await listMovements(variant.id, 1)).total);
  });
});
