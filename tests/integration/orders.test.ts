import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { closeDb } from "@/lib/db/client";
import { getOutboxEmail, listOutboxEmails } from "@/lib/data/dev-mailbox";
import { ORDER_CODE_PATTERN } from "@/lib/domain/order-code";
import { cancelOwnOrder } from "@/lib/orders/cancellation";
import { placeOrder } from "@/lib/orders/placement";
import { settlePayment } from "@/lib/orders/settlement";

import { raceFor, values } from "./helpers/race";
import {
  addCoupon,
  addFlashSale,
  booksOutOfBalance,
  createCustomer,
  fillCart,
  openCheckout,
  order,
  orderCount,
  orderRow,
  pointsOf,
  resetShop,
  setPoints,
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

// PLAN 6.2-6.7, 12.2: placing and cancelling orders against real MySQL,
// with transactions that really compete on separate connections.

let a: TestVariant;
let b: TestVariant;
let c: TestVariant;

const PRICE = { a: 300_000, b: 500_000, c: 1_200_000 };
const ROUNDS = 6;

const variantLock = (id: number) => ({
  sql: "SELECT id FROM variants WHERE id = ? FOR UPDATE",
  params: [id],
});
const userLock = (id: number) => ({
  sql: "SELECT id FROM users WHERE id = ? FOR UPDATE",
  params: [id],
});

/** Stock set by the test needs a movement, like any other stock change. */
async function setStock(id: number, stock: number) {
  await setVariant(id, { stock });
  await query(
    `INSERT INTO inventory_movements (variant_id, delta, reason, stock_after)
      VALUES (?, 0, 'adjustment', ?)`,
    [id, stock],
  );
}

beforeAll(async () => {
  [a, b, c] = (await resetShop()) as [TestVariant, TestVariant, TestVariant];
});

beforeEach(async () => {
  await query("UPDATE flash_sales SET is_active = 0");
  for (const [variant, price] of [
    [a, PRICE.a],
    [b, PRICE.b],
    [c, PRICE.c],
  ] as const) {
    await setVariant(variant.id, {
      price,
      compare_at_price: null,
      weight_g: 500,
      is_active: 1,
    });
    await setStock(variant.id, 50);
  }
});

afterAll(closeDb);

describe("placing an order (PLAN 6.2, 6.7)", () => {
  it("writes everything the order touches", async () => {
    const { userId, email } = await createCustomer({ points: 500 });
    await addCoupon("T-FULL", { value: 10, max_discount: 80_000 });
    const flash = await addFlashSale(a.id, { salePrice: 200_000, quota: 10 });
    // a: 2 at the flash price + 1 at the normal one, b: 1.
    const now = new Date();
    const { order: placed, effects } = await order(
      userId,
      [
        [a.id, 3],
        [b.id, 1],
      ],
      { couponCode: "T-FULL", points: 200, note: "Gọi trước khi giao" },
      now,
    );

    expect(placed.code).toMatch(ORDER_CODE_PATTERN);
    // subtotal 400k + 300k + 500k; the coupon skips flash-sale goods: 10% of
    // 800k = 80k; 1.120k after it ships free; 200 points = 20k.
    expect(await orderRow(placed.code)).toMatchObject({
      user_id: userId,
      status: "pending",
      payment_method: "cod",
      payment_status: "unpaid",
      payment_expires_at: null,
      subtotal: 1_200_000,
      discount_total: 80_000,
      points_used: 200,
      points_discount: 20_000,
      shipping_fee: 0,
      total: 1_100_000,
      points_earned: 110,
      coupon_code: "T-FULL",
      ship_name: "Nguyễn Văn Nhận",
      ship_phone: "0912345678",
      ship_province_code: "HY",
      ship_province_name: "Hưng Yên",
      ship_ward: "Phường Mỹ Hào",
      ship_street: "12 Phố Nối",
      note: "Gọi trước khi giao",
      placed_at: now,
    });
    expect(
      await query(
        `SELECT variant_id, product_name, variant_name, unit_price, original_price,
                flash_sale_item_id, quantity, line_total
          FROM order_items WHERE order_id = ? ORDER BY variant_id, unit_price`,
        [placed.id],
      ),
    ).toEqual([
      {
        variant_id: a.id,
        product_name: a.productName,
        variant_name: a.name,
        unit_price: 200_000,
        original_price: 300_000,
        flash_sale_item_id: flash,
        quantity: 2,
        line_total: 400_000,
      },
      {
        variant_id: a.id,
        product_name: a.productName,
        variant_name: a.name,
        unit_price: 300_000,
        original_price: 300_000,
        flash_sale_item_id: null,
        quantity: 1,
        line_total: 300_000,
      },
      {
        variant_id: b.id,
        product_name: b.productName,
        variant_name: b.name,
        unit_price: 500_000,
        original_price: 500_000,
        flash_sale_item_id: null,
        quantity: 1,
        line_total: 500_000,
      },
    ]);

    expect(await stockOf(a.id)).toBe(47);
    expect(await stockOf(b.id)).toBe(49);
    expect(await soldOf(flash)).toBe(2);
    expect(await usedCountOf("T-FULL")).toBe(1);
    expect(await pointsOf(userId)).toBe(300);
    expect(
      await query(
        `SELECT variant_id, delta, reason, ref_type, note, actor_id, stock_after
          FROM inventory_movements WHERE ref_id = ? AND ref_type = 'order'
          ORDER BY variant_id`,
        [placed.id],
      ),
    ).toEqual([
      {
        variant_id: a.id,
        delta: -3,
        reason: "order",
        ref_type: "order",
        note: `Đơn ${placed.code}`,
        actor_id: null,
        stock_after: 47,
      },
      {
        variant_id: b.id,
        delta: -1,
        reason: "order",
        ref_type: "order",
        note: `Đơn ${placed.code}`,
        actor_id: null,
        stock_after: 49,
      },
    ]);
    expect(
      await query(
        "SELECT delta, reason, balance_after FROM point_ledger WHERE order_id = ?",
        [placed.id],
      ),
    ).toEqual([{ delta: -200, reason: "order_redeemed", balance_after: 300 }]);
    expect(
      await query(
        `SELECT r.user_id, r.discount_amount, r.reverted_at FROM coupon_redemptions r
          JOIN coupons c ON c.id = r.coupon_id WHERE r.order_id = ? AND c.code = 'T-FULL'`,
        [placed.id],
      ),
    ).toEqual([
      { user_id: userId, discount_amount: 80_000, reverted_at: null },
    ]);
    expect(
      await query(
        "SELECT from_status, to_status, actor_id FROM order_events WHERE order_id = ?",
        [placed.id],
      ),
    ).toEqual([{ from_status: null, to_status: "pending", actor_id: null }]);
    expect(
      await scalar("SELECT COUNT(*) FROM payments WHERE order_id = ?", [
        placed.id,
      ]),
    ).toBe(0);
    expect(
      await scalar(
        `SELECT COUNT(*) FROM cart_items i JOIN carts c ON c.id = i.cart_id
          WHERE c.user_id = ?`,
        [userId],
      ),
    ).toBe(0);

    // Confirmation mail with the goods and the total, in the dev mailbox.
    expect([...effects.productIds].sort()).toEqual(
      [a.productId, b.productId].sort(),
    );
    const [mail] = await query<Record<string, string>>(
      "SELECT * FROM outbox_emails WHERE id = ?",
      effects.mailIds,
    );
    expect(mail).toMatchObject({ to: email, status: "dev" });
    expect(mail?.subject).toContain(placed.code);
    for (const text of [a.productName, "1.200.000₫", "-80.000₫", "1.100.000₫"])
      expect(mail?.text).toContain(text);
    // /dev/mailbox shows it first. The page itself is a 404 in the production
    // build the E2E tests visit, so this is where it is checked.
    const [newest] = await listOutboxEmails(1);
    expect(newest).toMatchObject({ to: email, subject: mail?.subject });
    expect(await getOutboxEmail(newest?.id ?? 0)).toMatchObject({
      html: expect.stringContaining(placed.code) as unknown,
      text: mail?.text,
      status: "dev",
    });
    expect(await booksOutOfBalance([a.id, b.id], [userId])).toEqual([]);
  });

  it("a VNPay order waits 15 minutes for its money and sends no mail yet", async () => {
    const { userId } = await createCustomer({ provinceCode: "HCM" });
    const now = new Date();
    const { order: placed, effects } = await order(
      userId,
      [[a.id, 1]],
      { paymentMethod: "vnpay" },
      now,
    );
    expect(await orderRow(placed.code)).toMatchObject({
      status: "pending_payment",
      payment_status: "unpaid",
      payment_expires_at: new Date(now.getTime() + 15 * 60_000),
      shipping_fee: 40_000,
      total: 340_000,
    });
    expect(placed.payment).toMatchObject({
      txnRef: `${placed.code}-1`,
      amount: 340_000,
      provider: "mock",
    });
    expect(
      await query(
        "SELECT provider, txn_ref, amount, status FROM payments WHERE order_id = ?",
        [placed.id],
      ),
    ).toEqual([
      {
        provider: "mock",
        txn_ref: `${placed.code}-1`,
        amount: 340_000,
        status: "pending",
      },
    ]);
    expect(effects.mailIds).toEqual([]);
    expect(await stockOf(a.id)).toBe(49);
  });

  it("records what a free-shipping coupon saved", async () => {
    const { userId } = await createCustomer({ provinceCode: "HCM" });
    await addCoupon("T-SHIP", { type: "free_shipping", value: 0 });
    const { order: placed } = await order(userId, [[a.id, 1]], {
      couponCode: "T-SHIP",
    });
    expect(await orderRow(placed.code)).toMatchObject({
      discount_total: 0,
      shipping_fee: 0,
      total: 300_000,
      coupon_code: "T-SHIP",
    });
    expect(
      await scalar(
        "SELECT discount_amount FROM coupon_redemptions WHERE order_id = ?",
        [placed.id],
      ),
    ).toBe(40_000);
  });
});

describe("a free-shipping coupon on an order that ships free anyway", () => {
  it("is not used up, and still works for the next order", async () => {
    const { userId } = await createCustomer({ provinceCode: "HCM" });
    await addCoupon("T-SHIP2", { type: "free_shipping", value: 0 });
    const uses = async (orderId: number) => ({
      usedCount: await usedCountOf("T-SHIP2"),
      redemptions: await scalar(
        "SELECT COUNT(*) FROM coupon_redemptions WHERE order_id = ?",
        [orderId],
      ),
    });
    const { order: big } = await order(userId, [[a.id, 4]], {
      couponCode: "T-SHIP2",
    });
    expect(await orderRow(big.code)).toMatchObject({
      shipping_fee: 0,
      total: 1_200_000,
      coupon_code: null,
    });
    expect(await uses(big.id)).toEqual({ usedCount: 0, redemptions: 0 });

    // One use per customer, and it is still there.
    const { order: small } = await order(userId, [[a.id, 3]], {
      couponCode: "T-SHIP2",
    });
    expect(await orderRow(small.code)).toMatchObject({
      shipping_fee: 0,
      total: 900_000,
      coupon_code: "T-SHIP2",
    });
    expect(await uses(small.id)).toEqual({ usedCount: 1, redemptions: 1 });
  });
});

describe("refusals change nothing", () => {
  /** Everything an order could have touched. */
  const snapshot = async (userId: number) => ({
    orders: await orderCount(userId),
    stock: [await stockOf(a.id), await stockOf(b.id)],
    points: await pointsOf(userId),
    movements: await scalar("SELECT COUNT(*) FROM inventory_movements"),
    ledger: await scalar("SELECT COUNT(*) FROM point_ledger"),
    redemptions: await scalar("SELECT COUNT(*) FROM coupon_redemptions"),
    mails: await scalar("SELECT COUNT(*) FROM outbox_emails"),
    cart: await scalar(
      `SELECT COALESCE(SUM(i.quantity), 0) FROM cart_items i
        JOIN carts c ON c.id = i.cart_id WHERE c.user_id = ?`,
      [userId],
    ),
  });

  /** The page is opened, `change` happens, then the button is pressed. */
  async function refusedAfter(
    change: (userId: number) => Promise<unknown>,
    choice: Parameters<typeof openCheckout>[1] = {},
  ) {
    const { userId } = await createCustomer({ points: 1000 });
    await fillCart(userId, [
      [a.id, 3],
      [b.id, 1],
    ]);
    const input = await openCheckout(userId, choice);
    await change(userId);
    const before = await snapshot(userId);
    const result = await placeOrder(input, new Date());
    expect(await snapshot(userId)).toEqual(before);
    if (result.ok) throw new Error("the order went through");
    return { ...result, userId, input };
  }

  it("names the variant that ran short", async () => {
    const { reason, message } = await refusedAfter(() => setStock(a.id, 2));
    expect(reason).toBe("stock");
    expect(message).toBe(`Chỉ còn 2 sản phẩm ${a.productName}, ${a.name}.`);
  });

  it("names every line that is gone", async () => {
    const { message } = await refusedAfter(async () => {
      await setStock(a.id, 0);
      await setVariant(b.id, { is_active: 0 });
    });
    expect(message).toContain(`${a.productName}, ${a.name} đã hết hàng`);
    expect(message).toContain(`${b.productName}, ${b.name} đã ngừng bán`);
  });

  it("asks again when a price changed, with the new total", async () => {
    const { reason, message } = await refusedAfter(() =>
      setVariant(a.id, { price: 310_000 }),
    );
    expect(reason).toBe("changed");
    // 3 x 310k + 500k, free shipping.
    expect(message).toContain("Tổng mới là 1.430.000₫");
  });

  it("asks again when a price dropped, too", async () => {
    const { reason } = await refusedAfter(() =>
      setVariant(a.id, { price: 290_000 }),
    );
    expect(reason).toBe("changed");
  });

  it("asks again when the flash sale sold out meanwhile", async () => {
    const flash = await addFlashSale(a.id, { salePrice: 200_000, quota: 2 });
    const { reason, message } = await refusedAfter(() =>
      query("UPDATE flash_sale_items SET sold = quota WHERE id = ?", [flash]),
    );
    expect(reason).toBe("changed");
    expect(message).toContain("Tổng mới là 1.400.000₫");
    expect(await soldOf(flash)).toBe(2);
  });

  it("says when the coupon stopped working", async () => {
    await addCoupon("T-GONE", { usage_limit: 5 });
    const { reason, message } = await refusedAfter(
      () => query("UPDATE coupons SET used_count = 5 WHERE code = 'T-GONE'"),
      { couponCode: "T-GONE" },
    );
    expect(reason).toBe("coupon");
    expect(message).toContain("Mã đã hết lượt sử dụng");
    expect(await usedCountOf("T-GONE")).toBe(5);
  });

  it("says when the points were spent elsewhere", async () => {
    const { reason, message } = await refusedAfter(
      (userId) => setPoints(userId, 80),
      { points: 500 },
    );
    expect(reason).toBe("points");
    expect(message).toContain("Bạn chỉ có 80 điểm");
  });

  it("notices an address edited in another tab", async () => {
    const { reason } = await refusedAfter((userId) =>
      query("UPDATE addresses SET street = '99 Đường Khác' WHERE user_id = ?", [
        userId,
      ]),
    );
    expect(reason).toBe("changed");
  });

  it("does not deliver to an address of somebody else", async () => {
    const other = await createCustomer();
    const { userId } = await createCustomer();
    await fillCart(userId, [[a.id, 1]]);
    const input = await openCheckout(userId);
    const result = await placeOrder(
      { ...input, addressId: other.addressId },
      new Date(),
    );
    expect(result).toMatchObject({ ok: false, reason: "address" });
    expect(await orderCount(userId)).toBe(0);
  });

  it("has nothing to order from an empty cart", async () => {
    const { reason } = await refusedAfter((userId) => fillCart(userId, []));
    expect(reason).toBe("empty_cart");
  });

  it("goes through once the customer has seen the new page", async () => {
    const { userId } = await refusedAfter(() =>
      setVariant(a.id, { price: 310_000 }),
    );
    const again = await placeOrder(await openCheckout(userId), new Date());
    expect(again.ok).toBe(true);
  });
});

describe("two orders at the same moment", () => {
  it("the last unit goes to exactly one of them", async () => {
    const one = await createCustomer();
    const two = await createCustomer();
    for (let round = 0; round < ROUNDS; round += 1) {
      await setStock(a.id, 1);
      const inputs = [];
      for (const { userId } of [one, two]) {
        await fillCart(userId, [[a.id, 1]]);
        inputs.push(await openCheckout(userId));
      }
      const results = values(
        await raceFor(
          variantLock(a.id),
          inputs.map((input) => () => placeOrder(input, new Date())),
        ),
      );
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.find((result) => !result.ok)).toMatchObject({
        reason: "stock",
        message: `${a.productName}, ${a.name} đã hết hàng.`,
      });
      expect(await stockOf(a.id)).toBe(0);
      expect(
        (await orderCount(one.userId)) + (await orderCount(two.userId)),
      ).toBe(round + 1);
    }
    expect(await booksOutOfBalance([a.id], [])).toEqual([]);
  });

  it("without a helping hand either: 8 customers, 3 units", async () => {
    const customers = [];
    for (let index = 0; index < 8; index += 1) {
      customers.push(await createCustomer());
    }
    await setStock(b.id, 3);
    const inputs = [];
    for (const { userId } of customers) {
      await fillCart(userId, [[b.id, 1]]);
      inputs.push(await openCheckout(userId));
    }
    const results = await Promise.all(
      inputs.map((input) => placeOrder(input, new Date())),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(3);
    expect(await stockOf(b.id)).toBe(0);
  });

  it("carts in opposite order do not block each other", async () => {
    const one = await createCustomer();
    const two = await createCustomer();
    for (let round = 0; round < ROUNDS; round += 1) {
      await fillCart(one.userId, [
        [a.id, 1],
        [b.id, 1],
        [c.id, 1],
      ]);
      await fillCart(two.userId, [
        [c.id, 1],
        [b.id, 1],
        [a.id, 1],
      ]);
      const inputs = [
        await openCheckout(one.userId),
        await openCheckout(two.userId),
      ];
      const results = await Promise.all(
        inputs.map((input) => placeOrder(input, new Date())),
      );
      expect(results.map((result) => result.ok)).toEqual([true, true]);
    }
    expect(await stockOf(a.id)).toBe(50 - 2 * ROUNDS);
  });

  it("the last flash-sale unit is sold once; the other is asked again", async () => {
    const one = await createCustomer();
    const two = await createCustomer();
    for (let round = 0; round < ROUNDS; round += 1) {
      await query("UPDATE flash_sales SET is_active = 0");
      const flash = await addFlashSale(a.id, {
        salePrice: 200_000,
        quota: 5,
        sold: 4,
      });
      const inputs = [];
      for (const { userId } of [one, two]) {
        await fillCart(userId, [[a.id, 1]]);
        inputs.push(await openCheckout(userId));
      }
      const results = values(
        await raceFor(
          variantLock(a.id),
          inputs.map((input) => () => placeOrder(input, new Date())),
        ),
      );
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      const refused = results.find((result) => !result.ok);
      expect(refused).toMatchObject({ reason: "changed" });
      expect(await soldOf(flash)).toBe(5);
    }
  });

  it("the last use of a coupon goes to one customer", async () => {
    const one = await createCustomer();
    const two = await createCustomer();
    for (let round = 0; round < ROUNDS; round += 1) {
      const code = `T-LAST${round}`;
      await addCoupon(code, { usage_limit: 3, used_count: 2 });
      // Different goods: only the coupon is shared.
      await fillCart(one.userId, [[a.id, 1]]);
      await fillCart(two.userId, [[b.id, 1]]);
      const inputs = [
        await openCheckout(one.userId, { couponCode: code }),
        await openCheckout(two.userId, { couponCode: code }),
      ];
      const before = [await stockOf(a.id), await stockOf(b.id)];
      const results = values(
        await raceFor(
          {
            sql: "SELECT id FROM coupons WHERE code = ? FOR UPDATE",
            params: [code],
          },
          inputs.map((input) => () => placeOrder(input, new Date())),
        ),
      );
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.find((result) => !result.ok)).toMatchObject({
        reason: "coupon",
      });
      expect(await usedCountOf(code)).toBe(3);
      // The refused order gave its stock back with the rollback.
      const after = [await stockOf(a.id), await stockOf(b.id)];
      expect(after[0]! + after[1]!).toBe(before[0]! + before[1]! - 1);
    }
  });

  it("the same form sent twice at once places one order", async () => {
    const { userId } = await createCustomer({ points: 100_000 });
    for (let round = 0; round < ROUNDS; round += 1) {
      await setStock(a.id, 50);
      await fillCart(userId, [[a.id, 2]]);
      const input = await openCheckout(userId, { points: 100 });
      const balance = await pointsOf(userId);
      const results = values(
        await raceFor(userLock(userId), [
          () => placeOrder(input, new Date()),
          () => placeOrder(input, new Date()),
        ]),
      );
      const codes = results.map((result) => result.ok && result.order.code);
      expect(codes[0]).toMatch(ORDER_CODE_PATTERN);
      expect(codes[1]).toBe(codes[0]);
      expect(
        results.map((result) => result.ok && result.repeated).sort(),
      ).toEqual([false, true]);
      expect(await orderCount(userId)).toBe(round + 1);
      expect(await stockOf(a.id)).toBe(48);
      expect(await pointsOf(userId)).toBe(balance - 100);
    }
  });

  it("the key of one customer means nothing to another", async () => {
    const one = await createCustomer();
    const two = await createCustomer();
    const first = await order(one.userId, [[a.id, 1]]);
    const key = String((await orderRow(first.order.code)).idempotency_key);
    await fillCart(two.userId, [[a.id, 1]]);
    const second = await placeOrder(
      { ...(await openCheckout(two.userId)), idempotencyKey: key },
      new Date(),
    );
    expect(second).toMatchObject({ ok: true, repeated: false });
    if (second.ok) expect(second.order.code).not.toBe(first.order.code);
  });

  it("two tabs cannot order one cart twice", async () => {
    const { userId } = await createCustomer();
    for (let round = 0; round < ROUNDS; round += 1) {
      await fillCart(userId, [[a.id, 1]]);
      // Two pages: two keys, one cart.
      const inputs = [await openCheckout(userId), await openCheckout(userId)];
      const results = values(
        await raceFor(
          userLock(userId),
          inputs.map((input) => () => placeOrder(input, new Date())),
        ),
      );
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.find((result) => !result.ok)).toMatchObject({
        reason: "empty_cart",
      });
    }
  });

  it("points and a once-per-customer coupon are not spent twice", async () => {
    const { userId } = await createCustomer();
    for (let round = 0; round < ROUNDS; round += 1) {
      const code = `T-ONCE${round}`;
      await addCoupon(code);
      await setPoints(userId, 100);
      const choice = { couponCode: code, points: 100 };
      await fillCart(userId, [[a.id, 1]]);
      const inputs = [
        await openCheckout(userId, choice),
        await openCheckout(userId, choice),
      ];
      // Whoever comes second finds an empty cart. It fills it and tries
      // again, so only the points and the coupon are left to stop it.
      const results = values(
        await raceFor(
          userLock(userId),
          inputs.map((input) => async () => {
            const result = await placeOrder(input, new Date());
            if (result.ok || result.reason !== "empty_cart") return result;
            await fillCart(userId, [[a.id, 1]]);
            return placeOrder(input, new Date());
          }),
        ),
      );
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.find((result) => !result.ok)).toMatchObject({
        reason: "coupon",
      });
      expect(await pointsOf(userId)).toBe(0);
      expect(await usedCountOf(code)).toBe(1);
      expect(await booksOutOfBalance([], [userId])).toEqual([]);
    }
  });
});

describe("points spent in two places at once", () => {
  it("an order and an adjustment cannot both take the same points", async () => {
    const { userId } = await createCustomer();
    for (let round = 0; round < ROUNDS; round += 1) {
      await setPoints(userId, 100);
      await fillCart(userId, [[a.id, 1]]);
      const input = await openCheckout(userId, { points: 100 });
      const [placed, spent] = values(
        await raceFor<boolean>(userLock(userId), [
          async () => (await placeOrder(input, new Date())).ok,
          // What another feature that spends points has to do (PLAN 6.4).
          async () => {
            const result = await query(
              `UPDATE users SET points_balance = points_balance - 100
                WHERE id = ? AND points_balance >= 100`,
              [userId],
            );
            return (
              (result as unknown as { affectedRows: number }).affectedRows === 1
            );
          },
        ]),
      );
      expect([placed, spent].filter(Boolean)).toHaveLength(1);
      expect(await pointsOf(userId)).toBe(0);
    }
  });
});

describe("cancelling (PLAN 6.5)", () => {
  async function bigOrder(paymentMethod: "cod" | "vnpay" = "cod") {
    const { userId, email } = await createCustomer({ points: 500 });
    const code = `T-BACK${userId}`;
    await addCoupon(code, { usage_limit: 10, used_count: 4 });
    const flash = await addFlashSale(a.id, {
      salePrice: 200_000,
      quota: 10,
      sold: 3,
    });
    const { order: placed } = await order(
      userId,
      [
        [a.id, 3],
        [b.id, 2],
      ],
      { couponCode: code, points: 200, paymentMethod },
    );
    expect([
      await stockOf(a.id),
      await stockOf(b.id),
      await soldOf(flash),
      await usedCountOf(code),
      await pointsOf(userId),
    ]).toEqual([47, 48, 5, 5, 300]);
    return { userId, email, coupon: code, flash, placed };
  }

  async function expectEverythingBack(
    of: Awaited<ReturnType<typeof bigOrder>>,
  ) {
    const { userId, coupon, flash, placed } = of;
    expect([
      await stockOf(a.id),
      await stockOf(b.id),
      await soldOf(flash),
      await usedCountOf(coupon),
      await pointsOf(userId),
    ]).toEqual([50, 50, 3, 4, 500]);
    expect(
      await query(
        `SELECT variant_id, delta, reason, stock_after FROM inventory_movements
          WHERE ref_type = 'order' AND ref_id = ? AND reason = 'order_cancel'
          ORDER BY variant_id`,
        [placed.id],
      ),
    ).toEqual([
      { variant_id: a.id, delta: 3, reason: "order_cancel", stock_after: 50 },
      { variant_id: b.id, delta: 2, reason: "order_cancel", stock_after: 50 },
    ]);
    expect(
      await query(
        `SELECT delta, reason, balance_after FROM point_ledger
          WHERE order_id = ? ORDER BY id`,
        [placed.id],
      ),
    ).toEqual([
      { delta: -200, reason: "order_redeemed", balance_after: 300 },
      { delta: 200, reason: "order_cancel_refund", balance_after: 500 },
    ]);
    expect(
      await scalar(
        `SELECT COUNT(*) FROM coupon_redemptions
          WHERE order_id = ? AND reverted_at IS NOT NULL`,
        [placed.id],
      ),
    ).toBe(1);
    expect(await booksOutOfBalance([a.id, b.id], [userId])).toEqual([]);
  }

  it("gives back stock, flash-sale units, the coupon and the points", async () => {
    const made = await bigOrder();
    const now = new Date();
    const result = await cancelOwnOrder(
      made.userId,
      made.placed.code,
      "wrong_item",
      now,
    );
    if (!result.ok) throw new Error(result.reason);
    await expectEverythingBack(made);
    expect(await orderRow(made.placed.code)).toMatchObject({
      status: "cancelled",
      payment_status: "unpaid",
      cancelled_at: now,
      cancelled_reason: "Đặt nhầm sản phẩm hoặc số lượng.",
    });
    expect(
      await query(
        `SELECT from_status, to_status, note FROM order_events
          WHERE order_id = ? ORDER BY id DESC LIMIT 1`,
        [made.placed.id],
      ),
    ).toEqual([
      {
        from_status: "pending",
        to_status: "cancelled",
        note: "Khách hủy: Đặt nhầm sản phẩm hoặc số lượng",
      },
    ]);
    const [mail] = await query<Record<string, string>>(
      "SELECT * FROM outbox_emails WHERE id = ?",
      result.effects.mailIds,
    );
    expect(mail?.to).toBe(made.email);
    expect(mail?.subject).toBe(`Đơn ${made.placed.code} đã hủy`);
    expect(mail?.text).toContain("200 điểm");
    expect([...result.effects.productIds].sort()).toEqual(
      [a.productId, b.productId].sort(),
    );
  });

  it("the coupon can be used again afterwards", async () => {
    const made = await bigOrder();
    await cancelOwnOrder(made.userId, made.placed.code, "other", new Date());
    const again = await order(made.userId, [[b.id, 1]], {
      couponCode: made.coupon,
    });
    expect(await orderRow(again.order.code)).toMatchObject({
      coupon_code: made.coupon,
      discount_total: 50_000,
    });
  });

  it("pressing the button twice gives everything back once", async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      await query("UPDATE flash_sales SET is_active = 0");
      await setStock(a.id, 50);
      await setStock(b.id, 50);
      const made = await bigOrder();
      const cancel = () =>
        cancelOwnOrder(made.userId, made.placed.code, "other", new Date());
      const results = values(
        await raceFor(userLock(made.userId), [cancel, cancel]),
      );
      expect(results.map((result) => result.ok).sort()).toEqual([false, true]);
      expect(results.find((result) => !result.ok)).toEqual({
        ok: false,
        reason: "already_cancelled",
      });
      await expectEverythingBack(made);
    }
  });

  it("a waiting VNPay order can be given up; its payment is closed", async () => {
    const made = await bigOrder("vnpay");
    const result = await cancelOwnOrder(
      made.userId,
      made.placed.code,
      "payment",
      new Date(),
    );
    expect(result.ok).toBe(true);
    await expectEverythingBack(made);
    expect(await orderRow(made.placed.code)).toMatchObject({
      status: "cancelled",
      payment_status: "failed",
    });
    expect(
      await query("SELECT status FROM payments WHERE order_id = ?", [
        made.placed.id,
      ]),
    ).toEqual([{ status: "failed" }]);
  });

  it("a paid order that is cancelled still shows the money the shop holds", async () => {
    const made = await bigOrder("vnpay");
    const { payment } = made.placed;
    if (!payment) throw new Error("no payment");
    await settlePayment({ ...payment, success: true, summary: {} }, new Date());
    const result = await cancelOwnOrder(
      made.userId,
      made.placed.code,
      "changed_mind",
      new Date(),
    );
    if (!result.ok) throw new Error(result.reason);
    await expectEverythingBack(made);
    expect(await orderRow(made.placed.code)).toMatchObject({
      status: "cancelled",
      payment_status: "paid",
    });
    const [mail] = await query<Record<string, string>>(
      "SELECT text FROM outbox_emails WHERE id = ?",
      result.effects.mailIds,
    );
    expect(mail?.text).toContain("Shop sẽ hoàn lại khoản đó");
  });

  it("is refused once the shop has confirmed", async () => {
    const made = await bigOrder();
    for (const status of ["confirmed", "shipping", "delivered", "completed"]) {
      await query("UPDATE orders SET status = ? WHERE id = ?", [
        status,
        made.placed.id,
      ]);
      expect(
        await cancelOwnOrder(
          made.userId,
          made.placed.code,
          "other",
          new Date(),
        ),
      ).toEqual({ ok: false, reason: "too_late" });
    }
    expect(await stockOf(a.id)).toBe(47);
  });

  it("nobody cancels the order of somebody else", async () => {
    const made = await bigOrder();
    const stranger = await createCustomer();
    expect(
      await cancelOwnOrder(
        stranger.userId,
        made.placed.code,
        "other",
        new Date(),
      ),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(await orderRow(made.placed.code)).toMatchObject({
      status: "pending",
    });
  });

  it("an order and a cancellation of the same goods can cross", async () => {
    const { userId } = await createCustomer();
    for (let round = 0; round < ROUNDS; round += 1) {
      const { order: old } = await order(userId, [
        [a.id, 1],
        [b.id, 1],
      ]);
      await fillCart(userId, [
        [b.id, 1],
        [a.id, 1],
      ]);
      const input = await openCheckout(userId);
      const [placed, cancelled] = await Promise.all([
        placeOrder(input, new Date()),
        cancelOwnOrder(userId, old.code, "other", new Date()),
      ]);
      expect([placed.ok, cancelled.ok]).toEqual([true, true]);
    }
    expect(await stockOf(a.id)).toBe(50 - ROUNDS);
    expect(await booksOutOfBalance([a.id, b.id], [userId])).toEqual([]);
  });
});
