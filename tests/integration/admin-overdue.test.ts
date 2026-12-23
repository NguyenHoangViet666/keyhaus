import type { ReactNode } from "react";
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

import { GET as exportOrders } from "@/app/api/admin/export/orders/route";
import OrderPage from "@/app/admin/orders/[code]/page";
import OrdersPage from "@/app/admin/orders/page";
import DashboardPage from "@/app/admin/page";
import { productTag } from "@/lib/data/cache-tags";
import { closeDb } from "@/lib/db/client";

import { ACCOUNTS, signInAs } from "./helpers/admin";
import {
  nextCacheMock,
  resetBrowsers,
  runAfterTasks,
} from "./helpers/next-request";
import { asyncParts } from "./helpers/pages";
import {
  booksOutOfBalance,
  createCustomer,
  order,
  orderRow,
  pointsOf,
  resetShop,
  setVariant,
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
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  ...(await import("./helpers/next-request")).nextServerMock,
}));

// PLAN 6.11: an unpaid VNPay order is cancelled after 15 minutes "when
// somebody reads it". Staff who read orders are somebody too.

let a: TestVariant;
let b: TestVariant;

const HOURS_AGO = (hours: number) => new Date(Date.now() - hours * 3_600_000);

const settled = (code: string) =>
  orderRow(code).then((row) => String(row.status));

/** Runs the parts of a page that read data, as a request would: their props. */
async function open(page: ReactNode): Promise<string> {
  const shown = await Promise.all(asyncParts(page).map((part) => part()));
  // Without the bookkeeping React adds to elements, which has cycles.
  return JSON.stringify(shown, (key, value: unknown) =>
    key === "type" || key.startsWith("_") ? undefined : value,
  );
}

const openOrder = (code: string) =>
  open(
    OrderPage({
      params: Promise.resolve({ code }),
      searchParams: Promise.resolve({}),
    }),
  );
const openList = (searchParams: Record<string, string> = {}) =>
  open(
    OrdersPage({
      params: Promise.resolve({}),
      searchParams: Promise.resolve(searchParams),
    }),
  );

const unpaid = (userId: number, variantId: number, at: Date, points = 0) =>
  order(userId, [[variantId, 3]], { paymentMethod: "vnpay", points }, at).then(
    (placed) => placed.order.code,
  );

beforeAll(async () => {
  [a, b] = (await resetShop()) as [TestVariant, TestVariant];
});

beforeEach(async () => {
  resetBrowsers();
  await signInAs(ACCOUNTS.admin);
  await runAfterTasks();
  nextCacheMock.revalidateTag.mockClear();
  // Nothing left over from the seed or the test before.
  await query(
    "UPDATE orders SET status = 'cancelled' WHERE status = 'pending_payment'",
  );
  await query(
    "UPDATE orders SET status = 'completed' WHERE status = 'delivered'",
  );
  for (const { id } of [a, b]) {
    await setVariant(id, { price: 300_000, stock: 200, is_active: 1 });
    await query("DELETE FROM inventory_movements WHERE variant_id = ?", [id]);
  }
});

afterAll(closeDb);

describe("an overdue VNPay order", () => {
  it("is cancelled when staff open it, and everything goes back", async () => {
    const { userId } = await createCustomer({ points: 200 });
    const code = await unpaid(userId, a.id, HOURS_AGO(3), 100);
    const inTime = await unpaid(userId, a.id, new Date());
    expect([await stockOf(a.id), await pointsOf(userId)]).toEqual([194, 100]);

    const shown = await openOrder(code);
    expect(await settled(code)).toBe("cancelled");
    // The page that did it already says so.
    expect(shown).toContain('"status":"cancelled"');
    expect(shown).not.toContain('"status":"pending_payment"');
    expect([await stockOf(a.id), await pointsOf(userId)]).toEqual([197, 200]);
    expect(await booksOutOfBalance([a.id], [userId])).toEqual([]);
    expect(await settled(inTime)).toBe("pending_payment");

    // The product page shows the stock again, once the response is out.
    expect(nextCacheMock.revalidateTag).not.toHaveBeenCalled();
    await runAfterTasks();
    expect(nextCacheMock.revalidateTag).toHaveBeenCalledWith(
      productTag(a.productId),
      { expire: 0 },
    );
  });

  it("is cancelled when staff open the list or the dashboard", async () => {
    const { userId } = await createCustomer();
    const first = await unpaid(userId, a.id, HOURS_AGO(1));
    const list = await openList({ status: "pending_payment" });
    expect(await settled(first)).toBe("cancelled");
    expect(list).not.toContain(first);

    const second = await unpaid(userId, a.id, HOURS_AGO(1));
    const dashboard = await open(DashboardPage());
    expect(await settled(second)).toBe("cancelled");
    expect(dashboard).toContain(second);
    expect(dashboard).not.toContain('"status":"pending_payment"');
  });

  it("is a cancelled order in the CSV", async () => {
    const { userId } = await createCustomer();
    const code = await unpaid(userId, a.id, HOURS_AGO(1));
    const response = await exportOrders(
      new NextRequest(
        `http://localhost:3000/api/admin/export/orders?q=${code}`,
      ),
    );
    expect(await response.text()).toMatch(
      new RegExp(`^${code},[^,]*,Đã hủy,`, "m"),
    );
  });
});

describe("many overdue orders at once", () => {
  it("costs one visit no more than a page of them, newest first", async () => {
    const codes: string[] = [];
    for (let index = 0; index < 23; index += 1) {
      const { userId } = await createCustomer();
      codes.push(await unpaid(userId, a.id, HOURS_AGO(30 - index)));
    }
    const left = () =>
      query<{ code: string }>(
        "SELECT code FROM orders WHERE status = 'pending_payment' ORDER BY id",
      ).then((rows) => rows.map((row) => row.code));

    await openList();
    expect(await left()).toEqual(codes.slice(0, 3));
    // One order takes care of itself only.
    await openOrder(codes[1]!);
    expect(await left()).toEqual([codes[0], codes[2]]);
    await openList();
    expect(await left()).toEqual([]);
    expect(await stockOf(a.id)).toBe(200);
  });

  it("still shows the page when one of them cannot be cancelled", async () => {
    const { userId } = await createCustomer();
    const fine = await unpaid(userId, a.id, HOURS_AGO(2));
    const broken = await unpaid(userId, b.id, HOURS_AGO(1));
    // Giving 3 units back does not fit into the column any more.
    await setVariant(b.id, { stock: 4_294_967_295 });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await openList()).toContain(broken);
      expect(await openOrder(broken)).toContain(broken);
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
    expect(await settled(broken)).toBe("pending_payment");
    expect(await settled(fine)).toBe("cancelled");
    expect(
      await scalar("SELECT COUNT(*) FROM orders WHERE code = ?", [broken]),
    ).toBe(1);
  });
});
