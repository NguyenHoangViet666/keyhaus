import { randomUUID } from "node:crypto";

import { createAddress } from "@/lib/addresses/service";
import { readCheckout } from "@/lib/data/checkout";
import type { PaymentMethod } from "@/lib/domain/enums";
import {
  placeOrder,
  type PlaceOrderInput,
  type PlaceOrderResult,
} from "@/lib/orders/placement";

import { runSeed } from "../../../scripts/seed/index";
import { query, resetTestDatabase, scalar } from "./test-db";
import { createTestUser } from "./users";

/** Seeded shop with a few variants whose price, stock and weight tests set. */

export type TestVariant = {
  id: number;
  productId: number;
  productName: string;
  name: string;
};

export async function resetShop(): Promise<TestVariant[]> {
  await resetTestDatabase();
  await runSeed({ now: new Date("2026-12-20T03:00:00Z"), writeImages: false });
  // Orders refer to old sales, so they are switched off, not deleted.
  await query("UPDATE flash_sales SET is_active = 0");
  return query<TestVariant>(
    `SELECT v.id, v.product_id AS productId, p.name AS productName, v.name
      FROM variants v JOIN products p ON p.id = v.product_id
      WHERE v.id IN (
        SELECT MIN(v2.id) FROM variants v2 JOIN products p2 ON p2.id = v2.product_id
          WHERE v2.is_active AND p2.status = 'active' GROUP BY p2.id)
      ORDER BY v.id LIMIT 6`,
  );
}

export async function setVariant(
  id: number,
  fields: Record<string, number | null>,
): Promise<void> {
  await query(
    `UPDATE variants SET ${Object.keys(fields)
      .map((key) => `${key} = ?`)
      .join(", ")} WHERE id = ?`,
    [...Object.values(fields), id],
  );
}

/** A flash sale that runs whenever the test runs. Returns the item id. */
export async function addFlashSale(
  variantId: number,
  item: { salePrice: number; quota: number; sold?: number },
): Promise<number> {
  await query(
    `INSERT INTO flash_sales (name, starts_at, ends_at, is_active)
      VALUES ('Test', '2000-01-01', '2099-01-01', 1)`,
  );
  await query(
    `INSERT INTO flash_sale_items (flash_sale_id, variant_id, sale_price, quota, sold)
      SELECT MAX(id), ?, ?, ?, ? FROM flash_sales`,
    [variantId, item.salePrice, item.quota, item.sold ?? 0],
  );
  return scalar("SELECT MAX(id) FROM flash_sale_items");
}

export async function addCoupon(
  code: string,
  fields: Record<string, unknown> = {},
): Promise<void> {
  const row = {
    code,
    type: "percent",
    value: 10,
    max_discount: 100_000,
    min_subtotal: 0,
    starts_at: "2000-01-01",
    ends_at: "2099-01-01",
    per_user_limit: 1,
    ...fields,
  };
  await query(
    `INSERT INTO coupons (${Object.keys(row).join(", ")})
      VALUES (${Object.keys(row)
        .map(() => "?")
        .join(", ")})`,
    Object.values(row),
  );
}

let customers = 0;

/** A customer with an address in the warehouse province and `points`. */
export async function createCustomer({
  points = 0,
  provinceCode = "HY",
}: { points?: number; provinceCode?: string } = {}): Promise<{
  userId: number;
  email: string;
  addressId: number;
}> {
  customers += 1;
  const email = `khach${customers}@example.com`;
  const userId = await createTestUser({ email });
  await setPoints(userId, points);
  const address = await createAddress(
    userId,
    {
      recipientName: "Nguyễn Văn Nhận",
      phone: "0912345678",
      provinceCode,
      ward: "Phường Mỹ Hào",
      street: "12 Phố Nối",
      isDefault: true,
    },
    new Date(),
  );
  if (!address.ok) throw new Error(address.reason);
  return { userId, email, addressId: address.id };
}

/** Balance and ledger together, like the app does. */
export async function setPoints(userId: number, points: number) {
  await query("DELETE FROM point_ledger WHERE user_id = ?", [userId]);
  await query("UPDATE users SET points_balance = ? WHERE id = ?", [
    points,
    userId,
  ]);
  if (points > 0) {
    await query(
      `INSERT INTO point_ledger (user_id, delta, reason, balance_after)
        VALUES (?, ?, 'admin_adjust', ?)`,
      [userId, points, points],
    );
  }
}

/** Replaces the cart of a user: variant id -> units. */
export async function fillCart(
  userId: number,
  lines: ReadonlyArray<readonly [variantId: number, quantity: number]>,
): Promise<void> {
  await query("DELETE FROM carts WHERE user_id = ?", [userId]);
  await query("INSERT INTO carts (user_id) VALUES (?)", [userId]);
  for (const [variantId, quantity] of lines) {
    await query(
      `INSERT INTO cart_items (cart_id, variant_id, quantity)
        SELECT id, ?, ? FROM carts WHERE user_id = ?`,
      [variantId, quantity, userId],
    );
  }
}

export type OrderChoice = {
  paymentMethod?: PaymentMethod;
  couponCode?: string | null;
  points?: number;
  note?: string | null;
};

/** Opens the checkout page: what the form of this customer would send. */
export async function openCheckout(
  userId: number,
  {
    paymentMethod = "cod",
    couponCode = null,
    points = 0,
    note = null,
  }: OrderChoice = {},
  now = new Date(),
): Promise<PlaceOrderInput> {
  const pointsBalance = await scalar(
    "SELECT points_balance FROM users WHERE id = ?",
    [userId],
  );
  const view = await readCheckout(
    { id: userId, pointsBalance },
    { addressId: null, points, couponCode },
    now,
  );
  return {
    userId,
    idempotencyKey: view?.idempotencyKey ?? randomUUID(),
    quote: view?.quote ?? "",
    addressId: view?.addressId ?? 0,
    paymentMethod,
    points: view?.points.used ?? 0,
    couponCode,
    note,
  };
}

/** Fills the cart, opens the checkout and places the order. */
export async function order(
  userId: number,
  lines: ReadonlyArray<readonly [variantId: number, quantity: number]>,
  choice: OrderChoice = {},
  now = new Date(),
): Promise<Extract<PlaceOrderResult, { ok: true }>> {
  await fillCart(userId, lines);
  const result = await placeOrder(await openCheckout(userId, choice, now), now);
  if (!result.ok) throw new Error(`order refused: ${result.message}`);
  return result;
}

export const stockOf = (variantId: number) =>
  scalar("SELECT stock FROM variants WHERE id = ?", [variantId]);
export const soldOf = (flashSaleItemId: number) =>
  scalar("SELECT sold FROM flash_sale_items WHERE id = ?", [flashSaleItemId]);
export const usedCountOf = (code: string) =>
  scalar("SELECT used_count FROM coupons WHERE code = ?", [code]);
export const pointsOf = (userId: number) =>
  scalar("SELECT points_balance FROM users WHERE id = ?", [userId]);
export const orderCount = (userId: number) =>
  scalar("SELECT COUNT(*) FROM orders WHERE user_id = ?", [userId]);

export async function orderRow(code: string) {
  const [row] = await query<Record<string, string | number | Date | null>>(
    "SELECT * FROM orders WHERE code = ?",
    [code],
  );
  if (!row) throw new Error(`no order ${code}`);
  return row;
}

/** Hands the order over to the customer at `at`, without the points. */
export async function deliver(code: string, at: Date): Promise<void> {
  await query(
    "UPDATE orders SET status = 'delivered', delivered_at = ? WHERE code = ?",
    [at, code],
  );
}

/**
 * The two running balances agree with their history: every variant's stock is
 * the `stock_after` of its last movement, every wallet the sum of its ledger.
 */
export async function booksOutOfBalance(
  variantIds: ReadonlyArray<number>,
  userIds: ReadonlyArray<number>,
): Promise<string[]> {
  const wrong: string[] = [];
  for (const id of variantIds) {
    const [last] = await query<{ stockAfter: number }>(
      `SELECT stock_after AS stockAfter FROM inventory_movements
        WHERE variant_id = ? ORDER BY id DESC LIMIT 1`,
      [id],
    );
    const stock = await stockOf(id);
    if (last && last.stockAfter !== stock) {
      wrong.push(`variant ${id}: stock ${stock}, ledger ${last.stockAfter}`);
    }
  }
  for (const id of userIds) {
    const sum = await scalar(
      "SELECT COALESCE(SUM(delta), 0) FROM point_ledger WHERE user_id = ?",
      [id],
    );
    const balance = await pointsOf(id);
    if (sum !== balance) wrong.push(`user ${id}: ${balance}, ledger ${sum}`);
  }
  return wrong;
}
