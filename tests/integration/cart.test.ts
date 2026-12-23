import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { loginAction, logoutAction, registerAction } from "@/lib/actions/auth";
import {
  acceptCartPriceAction,
  addLeftOverAction,
  addToCartAction,
  applyCouponAction,
  dropLeftOverAction,
  removeCouponAction,
  removeFromCartAction,
  setCartQuantityAction,
} from "@/lib/actions/cart";
import { hashToken } from "@/lib/auth/tokens";
import * as cartService from "@/lib/cart/service";
import { getCart, getLeftOver, readCart } from "@/lib/data/cart";
import { closeDb } from "@/lib/db/client";
import { MAX_CART_LINES } from "@/lib/domain/cart";

import { runSeed } from "../../scripts/seed/index";
import {
  cookieJar,
  form,
  nextCacheMock,
  redirectOf,
  resetBrowsers,
  switchBrowser,
} from "./helpers/next-request";
import { query, resetTestDatabase, scalar } from "./helpers/test-db";
import { createTestUser, TEST_PASSWORD } from "./helpers/users";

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

// PLAN 6.10, 12.2: guest cart, user cart, merge on sign-in, line warnings,
// coupon in the cart. Real Server Actions against the real test database.

const EMAIL = "gio.hang@example.com";

/** Three ordinary variants with stock and prices this file controls. */
let a: number;
let b: number;
let c: number;
let userId: number;

const PRICE = { a: 300_000, b: 500_000, c: 1_200_000 };

const setVariant = (id: number, fields: Record<string, number | null>) =>
  query(
    `UPDATE variants SET ${Object.keys(fields)
      .map((key) => `${key} = ?`)
      .join(", ")} WHERE id = ?`,
    [...Object.values(fields), id],
  );

/** A flash sale that runs whenever this test runs. */
async function flashSale(
  variantId: number,
  { salePrice, quota, sold = 0 }: Record<string, number>,
) {
  await query(
    `INSERT INTO flash_sales (name, starts_at, ends_at, is_active)
      VALUES ('Test', '2000-01-01', '2099-01-01', 1)`,
  );
  await query(
    `INSERT INTO flash_sale_items (flash_sale_id, variant_id, sale_price, quota, sold)
      SELECT MAX(id), ?, ?, ?, ? FROM flash_sales`,
    [variantId, salePrice, quota, sold],
  );
}

async function coupon(code: string, fields: Record<string, unknown> = {}) {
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
    `INSERT INTO coupons (${Object.keys(row).join(", ")}) VALUES (${Object.keys(
      row,
    )
      .map(() => "?")
      .join(", ")})`,
    Object.values(row),
  );
}

beforeAll(async () => {
  await resetTestDatabase();
  await runSeed({
    now: new Date("2026-12-20T03:00:00Z"),
    writeImages: false,
  });
  userId = await createTestUser({ email: EMAIL });
  const rows = await query<{ id: number }>(
    `SELECT MIN(v.id) AS id FROM variants v JOIN products p ON p.id = v.product_id
      WHERE v.is_active AND p.status = 'active'
      GROUP BY p.id ORDER BY id LIMIT 3`,
  );
  [a, b, c] = rows.map((row) => row.id) as [number, number, number];
});

beforeEach(async () => {
  resetBrowsers();
  nextCacheMock.refresh.mockClear();
  await query("DELETE FROM carts");
  // Seeded orders point at old sales: switch them off instead.
  await query("UPDATE flash_sales SET is_active = 0");
  await query("DELETE FROM coupons WHERE code LIKE 'T-%'");
  for (const [id, price] of [
    [a, PRICE.a],
    [b, PRICE.b],
    [c, PRICE.c],
  ] as const) {
    await setVariant(id, {
      price,
      compare_at_price: null,
      stock: 50,
      is_active: 1,
      weight_g: 500,
    });
    await query(
      "UPDATE products SET status = 'active' WHERE id = (SELECT product_id FROM variants WHERE id = ?)",
      [id],
    );
  }
});

afterAll(async () => {
  await closeDb();
});

const add = (variantId: number, quantity = 1) =>
  addToCartAction({ variantId, quantity });
const setQuantity = (variantId: number, quantity: number) =>
  setCartQuantityAction({ variantId, quantity });
const signIn = (email = EMAIL) =>
  redirectOf(loginAction(null, form({ email, password: TEST_PASSWORD })));
const guestToken = () => cookieJar().get("kh_cart")?.value;
const applyCoupon = (code: string) => applyCouponAction(null, form({ code }));

/** variant id -> quantity of the cart this browser sees. */
const quantities = async () =>
  Object.fromEntries(
    (await getCart()).lines.map((line) => [line.variantId, line.quantity]),
  );
const lineOf = async (variantId: number) => {
  const line = (await getCart()).lines.find(
    (item) => item.variantId === variantId,
  );
  if (!line) throw new Error(`variant ${variantId} is not in the cart`);
  return line;
};
const cartCount = () => scalar("SELECT COUNT(*) FROM carts");

describe("guest cart", () => {
  it("starts with the first product and lives in an httpOnly cookie", async () => {
    expect(await getCart()).toMatchObject({ lines: [], units: 0 });
    expect(cookieJar().size).toBe(0);

    expect(await add(a, 2)).toMatchObject({ ok: true });
    expect(cookieJar().get("kh_cart")).toMatchObject({
      value: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      },
    });
    expect(nextCacheMock.refresh).toHaveBeenCalledOnce();
    expect(await getCart()).toMatchObject({
      units: 2,
      subtotal: 600_000,
      total: 600_000,
      shippingFee: null,
      toFreeShipping: 400_000,
      pointsEarned: 60,
      lines: [
        {
          variantId: a,
          quantity: 2,
          lineTotal: 600_000,
          prices: [{ quantity: 2, unitPrice: 300_000, flashSale: false }],
          problem: null,
          priceChange: null,
        },
      ],
    });
  });

  it("stores only the hash of the cookie", async () => {
    await add(a);
    const token = guestToken() ?? "";
    expect(await query("SELECT user_id, guest_token FROM carts")).toEqual([
      { user_id: null, guest_token: hashToken(token) },
    ]);
  });

  it("adds to the same line and puts the newest product first", async () => {
    await add(a, 2);
    await add(b);
    await add(a, 3);
    expect(await cartCount()).toBe(1);
    expect(
      (await getCart()).lines.map((line) => [line.variantId, line.quantity]),
    ).toEqual([
      [b, 1],
      [a, 5],
    ]);
  });

  it("keeps two browsers apart", async () => {
    await add(a);
    switchBrowser("other");
    expect(await quantities()).toEqual({});
    await add(b);
    expect(await quantities()).toEqual({ [b]: 1 });
    switchBrowser("default");
    expect(await quantities()).toEqual({ [a]: 1 });
  });

  it("opens nothing for a made-up cookie", async () => {
    await add(a);
    switchBrowser("other");
    for (const value of ["x", "' OR 1=1 --", "A".repeat(43)]) {
      cookieJar().set("kh_cart", { name: "kh_cart", value, options: {} });
      expect(await quantities()).toEqual({});
      expect(await setQuantity(a, 5)).toMatchObject({ ok: false });
      await removeFromCartAction({ variantId: a });
    }
    // The hash in the database is not a way in either.
    const [cart] = await query<{ guest_token: string }>(
      "SELECT guest_token FROM carts",
    );
    cookieJar().set("kh_cart", {
      name: "kh_cart",
      value: cart?.guest_token ?? "",
      options: {},
    });
    expect(await quantities()).toEqual({});
    switchBrowser("default");
    expect(await quantities()).toEqual({ [a]: 1 });
  });
});

describe("adding", () => {
  it("adds all of it or nothing, up to min(10, stock)", async () => {
    await setVariant(a, { stock: 3 });
    expect(await add(a, 4)).toMatchObject({
      ok: false,
      error: "Chỉ còn 3 chiếc.",
    });
    // A refusal leaves no empty cart and no cookie behind.
    expect(await cartCount()).toBe(0);
    expect(guestToken()).toBeUndefined();

    await add(a, 2);
    expect(await add(a, 2)).toMatchObject({
      ok: false,
      error: "Chỉ còn 3 chiếc, trong giỏ đã có 2.",
    });
    await add(b, 9);
    expect(await add(b, 2)).toMatchObject({
      ok: false,
      error: "Mỗi biến thể mua tối đa 10 chiếc một đơn, trong giỏ đã có 9.",
    });
    expect(await quantities()).toEqual({ [a]: 2, [b]: 9 });
  });

  it("refuses what is not on sale", async () => {
    await setVariant(a, { stock: 0 });
    expect(await add(a)).toMatchObject({
      ok: false,
      error: "Biến thể này vừa hết hàng.",
    });
    await setVariant(b, { is_active: 0 });
    expect(await add(b)).toMatchObject({ ok: false });
    await query(
      "UPDATE products SET status = 'draft' WHERE id = (SELECT product_id FROM variants WHERE id = ?)",
      [c],
    );
    expect(await add(c)).toMatchObject({ ok: false });
    expect(await add(999_999)).toMatchObject({
      ok: false,
      error: "Sản phẩm này đã ngừng bán.",
    });
    expect(await cartCount()).toBe(0);
  });

  it("refuses junk and ignores a price sent along", async () => {
    for (const quantity of [0, -1, 1.5, 11, Number.NaN]) {
      expect(await add(a, quantity)).toMatchObject({ ok: false });
    }
    expect(await add(-1)).toMatchObject({ ok: false });
    expect(await cartCount()).toBe(0);

    const withPrice = { variantId: a, quantity: 1, price: 1, unitPrice: 1 };
    expect(await addToCartAction(withPrice)).toMatchObject({ ok: true });
    expect((await getCart()).total).toBe(PRICE.a);
  });

  it("loses no unit when clicks arrive together", async () => {
    await add(a);
    const results = await Promise.all(Array.from({ length: 6 }, () => add(a)));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(await quantities()).toEqual({ [a]: 7 });
  });

  it("never passes the limit when clicks arrive together", async () => {
    await setVariant(a, { stock: 4 });
    await add(b);
    const results = await Promise.all(Array.from({ length: 8 }, () => add(a)));
    expect(results.filter((result) => result.ok)).toHaveLength(4);
    expect(await quantities()).toEqual({ [a]: 4, [b]: 1 });
  });

  it("creates one cart when the first products arrive together", async () => {
    await signIn();
    const results = await Promise.all([add(a), add(b), add(c)]);
    expect(results.every((result) => result.ok)).toBe(true);
    expect(await cartCount()).toBe(1);
    expect(await quantities()).toEqual({ [a]: 1, [b]: 1, [c]: 1 });
  });

  it("caps the number of different products", async () => {
    await signIn();
    await add(a);
    await query(
      `INSERT INTO cart_items (cart_id, variant_id, quantity)
        SELECT (SELECT id FROM carts), v.id, 1 FROM variants v
          WHERE v.id NOT IN (?, ?) ORDER BY v.id LIMIT ?`,
      [a, b, MAX_CART_LINES - 1],
    );
    expect(await add(b)).toMatchObject({
      ok: false,
      error: expect.stringContaining(`${MAX_CART_LINES} sản phẩm khác nhau`),
    });
    expect(await add(a)).toMatchObject({ ok: true });
  });
});

describe("changing and removing lines", () => {
  it("sets the quantity, however often it is sent", async () => {
    await add(a);
    await setQuantity(a, 4);
    await setQuantity(a, 4);
    expect(await quantities()).toEqual({ [a]: 4 });
  });

  it("goes up to the stock and always down", async () => {
    await add(a, 6);
    await setVariant(a, { stock: 3 });
    expect(await setQuantity(a, 7)).toMatchObject({
      ok: false,
      error: "Chỉ còn 3 chiếc.",
    });
    expect(await setQuantity(a, 5)).toMatchObject({ ok: true });
    expect(await setQuantity(a, 3)).toMatchObject({ ok: true });
    expect((await lineOf(a)).problem).toBeNull();
  });

  it("removes a line, twice without a complaint", async () => {
    await add(a);
    await add(b);
    expect(await removeFromCartAction({ variantId: a })).toMatchObject({
      ok: true,
    });
    expect(await removeFromCartAction({ variantId: a })).toMatchObject({
      ok: true,
    });
    expect(await quantities()).toEqual({ [b]: 1 });
  });

  it("explains a line that is gone", async () => {
    expect(await setQuantity(a, 2)).toMatchObject({
      ok: false,
      error: "Giỏ hàng đang trống.",
    });
    await add(a);
    expect(await setQuantity(b, 2)).toMatchObject({
      ok: false,
      error: "Sản phẩm này không còn trong giỏ.",
    });
  });
});

describe("opening the cart again (PLAN 6.10)", () => {
  it("announces a new price until the customer accepts it", async () => {
    await add(a, 2);
    await setVariant(a, { price: 350_000 });
    const warning = "Giá đã thay đổi từ 300.000₫ thành 350.000₫";
    expect(await lineOf(a)).toMatchObject({
      priceChange: warning,
      lineTotal: 700_000,
    });
    // Reading again, changing the quantity or adding more does not hide it.
    await setQuantity(a, 1);
    await add(a);
    expect((await lineOf(a)).priceChange).toBe(warning);
    expect(await acceptCartPriceAction({ variantId: a })).toMatchObject({
      ok: true,
    });
    expect((await lineOf(a)).priceChange).toBeNull();
  });

  it("announces the end of a flash sale", async () => {
    await flashSale(a, { salePrice: 200_000, quota: 5 });
    await add(a);
    expect(await lineOf(a)).toMatchObject({
      lineTotal: 200_000,
      priceChange: null,
    });
    await query(
      "UPDATE flash_sales SET ends_at = '2001-01-01' WHERE is_active",
    );
    expect(await lineOf(a)).toMatchObject({
      lineTotal: 300_000,
      priceChange: "Giá đã thay đổi từ 200.000₫ thành 300.000₫",
    });
  });

  it("keeps lines with a problem, out of the totals", async () => {
    await add(a, 4);
    await add(b);
    await add(c);
    await setVariant(a, { stock: 2 });
    await setVariant(b, { is_active: 0 });
    expect(await getCart()).toMatchObject({
      units: 6,
      blockedLines: 2,
      subtotal: PRICE.c,
      total: PRICE.c,
      lines: [
        { variantId: c, problem: null },
        {
          variantId: b,
          lineTotal: null,
          maxQuantity: 0,
          problem: { code: "discontinued", message: "Sản phẩm ngừng bán" },
        },
        {
          variantId: a,
          lineTotal: null,
          maxQuantity: 2,
          problem: { code: "not_enough", message: "Chỉ còn 2 chiếc" },
        },
      ],
    });
    await setVariant(a, { stock: 0 });
    expect((await lineOf(a)).problem).toEqual({
      code: "sold_out",
      message: "Hết hàng",
    });
    // Back in stock: the line counts again by itself.
    await setVariant(a, { stock: 4 });
    await setVariant(b, { is_active: 1 });
    expect(await getCart()).toMatchObject({
      blockedLines: 0,
      subtotal: 4 * PRICE.a + PRICE.b + PRICE.c,
      shippingFee: 0,
    });
  });

  it("splits a line above the flash-sale allowance", async () => {
    await flashSale(a, { salePrice: 200_000, quota: 20 });
    await add(a, 3);
    expect(await lineOf(a)).toMatchObject({
      lineTotal: 700_000,
      prices: [
        {
          quantity: 2,
          unitPrice: 200_000,
          originalPrice: 300_000,
          flashSale: true,
        },
        { quantity: 1, unitPrice: 300_000, flashSale: false },
      ],
    });
    await query(
      "UPDATE flash_sale_items SET sold = 19 WHERE quota = 20 AND variant_id = ? ORDER BY id DESC LIMIT 1",
      [a],
    );
    expect((await lineOf(a)).lineTotal).toBe(800_000);
  });
});

describe("signing in merges the guest cart (PLAN 6.10)", () => {
  const inUserCart = async () =>
    Object.fromEntries(
      (
        await query<{ variant_id: number; quantity: number }>(
          `SELECT i.variant_id, i.quantity FROM cart_items i
            JOIN carts c ON c.id = i.cart_id WHERE c.user_id = ?`,
          [userId],
        )
      ).map((row) => [row.variant_id, row.quantity]),
    );

  it("moves the guest cart as it is into an empty account", async () => {
    await add(a, 2);
    await add(b);
    await signIn();
    expect(await quantities()).toEqual({ [a]: 2, [b]: 1 });
    expect(await inUserCart()).toEqual({ [a]: 2, [b]: 1 });
    // The guest cart and its cookie are gone.
    expect(guestToken()).toBeUndefined();
    expect(await cartCount()).toBe(1);
  });

  it("adds up variants in both carts and keeps the others", async () => {
    await signIn();
    await add(a, 2);
    await add(b, 1);
    await redirectOf(logoutAction());
    expect(await quantities()).toEqual({});

    await add(a, 3);
    await add(c, 1);
    await signIn();
    expect(await quantities()).toEqual({ [a]: 5, [b]: 1, [c]: 1 });
    expect((await getCart()).total).toBe(5 * PRICE.a + PRICE.b + PRICE.c);
  });

  it("caps the sum at 10 and at the stock", async () => {
    await signIn();
    await add(a, 7);
    await add(b, 3);
    await add(c, 2);
    await redirectOf(logoutAction());
    await add(a, 6);
    await add(b, 3);
    await add(c, 2);
    await setVariant(b, { stock: 4 });
    await setVariant(c, { stock: 0 });
    await signIn();
    // Sold out meanwhile: one unit stays, with its warning.
    expect(await quantities()).toEqual({ [a]: 10, [b]: 4, [c]: 1 });
    expect((await lineOf(c)).problem?.code).toBe("sold_out");
  });

  it("keeps a guest line with a problem instead of dropping it", async () => {
    await add(a, 5);
    await setVariant(a, { stock: 2 });
    await signIn();
    expect(await lineOf(a)).toMatchObject({
      quantity: 5,
      problem: { code: "not_enough" },
    });
  });

  it("remembers the price the guest saw", async () => {
    await add(a);
    await setVariant(a, { price: 250_000 });
    await signIn();
    expect((await lineOf(a)).priceChange).toBe(
      "Giá đã thay đổi từ 300.000₫ thành 250.000₫",
    );
  });

  it("merges into a new account on sign-up", async () => {
    await add(a, 2);
    const email = "moi.dang.ky@example.com";
    await redirectOf(
      registerAction(
        null,
        form({
          fullName: "Người Mới",
          email,
          password: TEST_PASSWORD,
          confirmPassword: TEST_PASSWORD,
        }),
      ),
    );
    expect(await quantities()).toEqual({ [a]: 2 });
    expect(guestToken()).toBeUndefined();
    expect(
      await scalar(
        `SELECT COUNT(*) FROM carts c JOIN users u ON u.id = c.user_id
          WHERE u.email = ?`,
        [email],
      ),
    ).toBe(1);
  });

  it("changes nothing when the password is wrong", async () => {
    await add(a, 2);
    const token = guestToken();
    expect(
      await loginAction(null, form({ email: EMAIL, password: "Sai@12345" })),
    ).toMatchObject({ ok: false });
    expect(guestToken()).toBe(token);
    expect(await quantities()).toEqual({ [a]: 2 });
  });

  it("merges once when it is asked twice at the same moment", async () => {
    await signIn();
    await add(a, 1);
    await redirectOf(logoutAction());
    await add(a, 2);
    await add(b, 1);
    const token = guestToken() ?? "";
    const moved = await Promise.all([
      cartService.mergeGuestCart(token, userId, new Date()),
      cartService.mergeGuestCart(token, userId, new Date()),
    ]);
    expect(moved.sort()).toEqual([0, 2]);
    expect(await inUserCart()).toEqual({ [a]: 3, [b]: 1 });
  });

  describe("into a cart that is nearly full", () => {
    /** The account holds `count` other products already. */
    async function fillAccount(count: number) {
      await query("INSERT INTO carts (user_id) VALUES (?)", [userId]);
      await query(
        `INSERT INTO cart_items (cart_id, variant_id, quantity)
          SELECT (SELECT id FROM carts WHERE user_id = ?), id, 1 FROM variants
            WHERE id NOT IN (?, ?, ?) ORDER BY id LIMIT ?`,
        [userId, a, b, c, count],
      );
    }
    const leftOver = async () =>
      (await getLeftOver()).map((line) => [line.variantId, line.quantity]);

    it("stops at 50 products and says what stayed behind", async () => {
      await fillAccount(MAX_CART_LINES - 1);
      await add(a, 2);
      await add(b, 3);
      await add(c, 1);
      const token = guestToken();
      const landed = await signIn();

      const cart = await quantities();
      expect(Object.keys(cart)).toHaveLength(MAX_CART_LINES);
      // The last one put in goes first; nothing is dropped on the way.
      expect(cart).toMatchObject({ [c]: 1 });
      expect(await leftOver()).toEqual([
        [b, 3],
        [a, 2],
      ]);
      expect(guestToken()).toBe(token);
      // To the page that tells them, wherever they were going.
      expect(landed).toBe("/cart");

      // Still full: nothing moves, nothing is lost.
      expect(await addLeftOverAction()).toEqual({
        ok: false,
        error:
          "Giỏ đã có 50 sản phẩm khác nhau, còn 2 sản phẩm chưa vào được giỏ.",
      });
      expect(await leftOver()).toHaveLength(2);

      await removeFromCartAction({ variantId: c });
      expect(await addLeftOverAction()).toMatchObject({ ok: false });
      expect(await quantities()).toMatchObject({ [b]: 3 });
      expect(await leftOver()).toEqual([[a, 2]]);

      await removeFromCartAction({ variantId: b });
      expect(await addLeftOverAction()).toMatchObject({ ok: true });
      expect(await quantities()).toMatchObject({ [a]: 2 });
      expect(await leftOver()).toEqual([]);
      expect(guestToken()).toBeUndefined();
      expect(await cartCount()).toBe(1);
    });

    it("still adds up what is in both carts", async () => {
      await fillAccount(MAX_CART_LINES);
      const [shared] = await query<{ id: number }>(
        `SELECT v.id FROM cart_items i JOIN variants v ON v.id = i.variant_id
          JOIN products p ON p.id = v.product_id
          WHERE v.stock > 5 AND v.is_active AND p.status = 'active' LIMIT 1`,
      );
      const id = shared?.id ?? 0;
      await add(a);
      expect(await add(id, 2)).toMatchObject({ ok: true });
      await signIn();
      expect((await inUserCart())[id]).toBe(3);
      expect(await leftOver()).toEqual([[a, 1]]);
    });

    it("lets the customer drop what stayed behind, and only that", async () => {
      await fillAccount(MAX_CART_LINES);
      await add(a);
      // A guest has no leftovers: this would be the whole cart.
      expect(await dropLeftOverAction()).toMatchObject({ ok: false });
      expect(await getLeftOver()).toEqual([]);
      expect(await quantities()).toEqual({ [a]: 1 });
      await signIn();
      expect(await dropLeftOverAction()).toMatchObject({ ok: true });
      expect(await leftOver()).toEqual([]);
      expect(guestToken()).toBeUndefined();
      expect(Object.keys(await inUserCart())).toHaveLength(MAX_CART_LINES);
    });
  });

  it("does not stand in the way of signing in when it fails", async () => {
    await add(a, 2);
    const token = guestToken();
    const failure = vi
      .spyOn(cartService, "mergeGuestCart")
      .mockRejectedValueOnce(new Error("database went away"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await signIn()).toBe("/account");
    expect(log).toHaveBeenCalledOnce();
    expect(cookieJar().has("kh_session")).toBe(true);
    // Nothing is lost: the next sign-in brings the cart in.
    expect(guestToken()).toBe(token);
    failure.mockRestore();
    log.mockRestore();
    await signIn();
    expect(await quantities()).toEqual({ [a]: 2 });
  });

  it("shares the user's cart between devices, not after signing out", async () => {
    await signIn();
    await add(a);
    switchBrowser("phone");
    await signIn();
    await add(b);
    switchBrowser("default");
    expect(await quantities()).toEqual({ [a]: 1, [b]: 1 });
    await redirectOf(logoutAction());
    expect(await quantities()).toEqual({});
  });
});

describe("coupon in the cart (PLAN 6.3)", () => {
  const stored = () => cookieJar().get("kh_coupon");

  it("applies a valid code and stores only the code", async () => {
    await coupon("T-MUOI");
    await add(b);
    expect(await applyCoupon("  t-muoi ")).toMatchObject({
      ok: true,
      message: "Đã áp dụng mã T-MUOI.",
    });
    expect(stored()).toMatchObject({
      value: "T-MUOI",
      options: { httpOnly: true, sameSite: "lax", path: "/" },
    });
    expect(await getCart()).toMatchObject({
      coupon: { code: "T-MUOI", applied: true, message: null },
      subtotal: 500_000,
      couponDiscount: 50_000,
      total: 450_000,
    });
    await removeCouponAction();
    expect(stored()).toBeUndefined();
    expect(await getCart()).toMatchObject({ coupon: null, total: 500_000 });
  });

  it("explains a code that cannot be used and stores nothing", async () => {
    await add(b);
    await coupon("T-TAT", { is_active: 0 });
    await coupon("T-SOM", { starts_at: "2098-01-01" });
    await coupon("T-CU", { ends_at: "2001-01-01" });
    await coupon("T-HET", { usage_limit: 5, used_count: 5 });
    await coupon("T-LON", { min_subtotal: 800_000 });
    for (const [code, message] of [
      ["T-KHONG-CO", "Mã giảm giá không tồn tại"],
      ["T-TAT", "Mã giảm giá không tồn tại"],
      ["T-SOM", "Mã chưa đến thời gian sử dụng"],
      ["T-CU", "Mã đã hết hạn"],
      ["T-HET", "Mã đã hết lượt sử dụng"],
      ["T-LON", "Đơn tối thiểu 800.000₫ để dùng mã này (còn thiếu 300.000₫)"],
      ["T'; DROP TABLE carts", "Mã giảm giá không tồn tại"],
      ["X".repeat(300), "Mã giảm giá không tồn tại"],
      ["   ", "Nhập mã giảm giá"],
    ] as const) {
      expect(await applyCoupon(code)).toMatchObject({
        ok: false,
        fieldErrors: { code: [message] },
      });
    }
    expect(stored()).toBeUndefined();
  });

  it("does not match a code by its accents", async () => {
    await coupon("T-CHAO");
    await add(b);
    expect(await applyCoupon("T-CHÀO")).toMatchObject({ ok: false });
  });

  it("needs something in the cart", async () => {
    await coupon("T-MUOI");
    expect(await applyCoupon("T-MUOI")).toMatchObject({
      ok: false,
      error: "Giỏ hàng đang trống.",
    });
  });

  it("does not trust the cookie", async () => {
    await add(b);
    for (const value of ["HETHAN", "T-KHONG-CO"]) {
      cookieJar().set("kh_coupon", { name: "kh_coupon", value, options: {} });
      const cart = await getCart();
      expect(cart).toMatchObject({
        coupon: { applied: false, message: expect.any(String) },
        couponDiscount: 0,
        total: 500_000,
      });
    }
    cookieJar().set("kh_coupon", {
      name: "kh_coupon",
      value: "<script>",
      options: {},
    });
    expect((await getCart()).coupon).toBeNull();
  });

  it("comes back by itself when the cart qualifies again", async () => {
    await coupon("T-SAU", { min_subtotal: 900_000, max_discount: null });
    await add(b, 2);
    await applyCoupon("T-SAU");
    expect((await getCart()).couponDiscount).toBe(100_000);
    await setQuantity(b, 1);
    expect(await getCart()).toMatchObject({
      coupon: {
        code: "T-SAU",
        applied: false,
        message: "Đơn tối thiểu 900.000₫ để dùng mã này (còn thiếu 400.000₫)",
      },
      couponDiscount: 0,
      total: 500_000,
    });
    await setQuantity(b, 2);
    expect((await getCart()).couponDiscount).toBe(100_000);
  });

  it("counts the uses of the signed-in customer, not reverted ones", async () => {
    await coupon("T-MOT");
    const [order] = await query<{ id: number; user_id: number }>(
      `SELECT o.id, o.user_id FROM orders o
        LEFT JOIN coupon_redemptions r ON r.order_id = o.id
        WHERE r.id IS NULL LIMIT 1`,
    );
    if (!order) throw new Error("the seed has no order without a coupon");
    await query(
      `INSERT INTO coupon_redemptions (coupon_id, user_id, order_id, discount_amount)
        SELECT id, ?, ?, 1000 FROM coupons WHERE code = 'T-MOT'`,
      [userId, order.id],
    );
    await add(b);
    // A guest cannot be checked yet; signing in shows it.
    expect(await applyCoupon("T-MOT")).toMatchObject({ ok: true });
    await signIn();
    expect((await getCart()).coupon).toEqual({
      code: "T-MOT",
      applied: false,
      message: "Bạn đã dùng mã này rồi",
    });
    await query(
      "UPDATE coupon_redemptions SET reverted_at = NOW(3) WHERE order_id = ?",
      [order.id],
    );
    expect((await getCart()).coupon?.applied).toBe(true);
    await query("DELETE FROM coupon_redemptions WHERE order_id = ?", [
      order.id,
    ]);
  });

  it("leaves flash-sale lines out", async () => {
    await coupon("T-MUOI", { max_discount: null });
    await flashSale(a, { salePrice: 200_000, quota: 20 });
    await add(a, 2);
    await add(b);
    await applyCoupon("T-MUOI");
    expect(await getCart()).toMatchObject({
      subtotal: 900_000,
      couponDiscount: 50_000,
    });
  });

  it("ships free with a free-shipping code", async () => {
    await coupon("T-SHIP", { type: "free_shipping", value: 0 });
    await add(a);
    await applyCoupon("T-SHIP");
    expect(await getCart()).toMatchObject({
      couponDiscount: 0,
      shippingFee: 0,
      toFreeShipping: 0,
      total: 300_000,
    });
  });

  it("keeps a free-shipping code for later while the order ships free anyway", async () => {
    await coupon("T-SHIP2", { type: "free_shipping", value: 0 });
    await add(b, 2);
    const message = "Đơn đã được miễn phí giao hàng nên chưa cần dùng mã này";
    expect(await applyCoupon("T-SHIP2")).toMatchObject({
      ok: true,
      message: `Đã lưu mã T-SHIP2. ${message}.`,
    });
    expect(await getCart()).toMatchObject({
      coupon: { code: "T-SHIP2", applied: false, notNeeded: true, message },
      shippingFee: 0,
      total: 1_000_000,
    });
    // Below 1.000.000₫ it starts to work by itself.
    await setQuantity(b, 1);
    expect(await getCart()).toMatchObject({
      coupon: { code: "T-SHIP2", applied: true, message: null },
      shippingFee: 0,
      total: 500_000,
    });
  });

  it("does not follow the next person after signing out", async () => {
    await coupon("T-MUOI");
    await signIn();
    await add(b);
    await applyCoupon("T-MUOI");
    await redirectOf(logoutAction());
    expect(stored()).toBeUndefined();
  });
});

describe("the seeded customer", () => {
  it("has a readable cart without warnings", async () => {
    await resetTestDatabase();
    const now = new Date("2026-12-20T03:00:00Z");
    await runSeed({ now, writeImages: false });
    const owner = await scalar(
      "SELECT id FROM users WHERE email = 'khach@keyhaus.local'",
    );
    const cart = await readCart({ userId: owner }, { couponCode: null, now });
    expect(cart.lines).toHaveLength(2);
    expect(cart.blockedLines).toBe(0);
    expect(cart.lines.every((line) => line.priceChange === null)).toBe(true);
    expect(cart.total).toBe(cart.subtotal);
  });
});
