import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { loginAction } from "@/lib/actions/auth";
import { setWishlistAction, subscribeStockAction } from "@/lib/actions/shop";
import { getWishlist, isWishlisted } from "@/lib/data/wishlist";
import { closeDb } from "@/lib/db/client";
import { MAX_PENDING_PER_EMAIL } from "@/lib/shop/service";

import { runSeed } from "../../scripts/seed/index";
import { form, redirectOf, resetBrowsers } from "./helpers/next-request";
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

// PLAN Phase 4: wishlist needs an account, back-in-stock emails do not.

const NOW = new Date("2026-12-20T03:00:00Z");
const EMAIL = "yeu.thich@example.com";

let userId: number;
let productId: number;
let soldOut: number;
let inStock: number;

beforeAll(async () => {
  await resetTestDatabase();
  await runSeed({ now: NOW, writeImages: false });
  userId = await createTestUser({ email: EMAIL });
  productId = await scalar(
    "SELECT id FROM products WHERE slug = 'nordkey-n75'",
  );
  soldOut = await scalar(
    `SELECT v.id FROM variants v JOIN products p ON p.id = v.product_id
      WHERE v.stock = 0 AND v.is_active AND p.status = 'active' ORDER BY v.id LIMIT 1`,
  );
  inStock = await scalar(
    `SELECT v.id FROM variants v JOIN products p ON p.id = v.product_id
      WHERE v.stock > 0 AND v.is_active AND p.status = 'active' LIMIT 1`,
  );
});

beforeEach(async () => {
  resetBrowsers();
  await query("DELETE FROM wishlist_items WHERE user_id = ?", [userId]);
  await query("DELETE FROM stock_subscriptions");
});

afterAll(async () => {
  await closeDb();
});

const signIn = () =>
  redirectOf(
    loginAction(null, form({ email: EMAIL, password: TEST_PASSWORD })),
  );

describe("setWishlistAction", () => {
  const path = "/p/nordkey-n75";

  it("sends signed-out visitors to login and saves nothing", async () => {
    expect(
      await redirectOf(setWishlistAction({ productId, wanted: true, path })),
    ).toBe(`/login?next=${encodeURIComponent(path)}`);
    expect(
      await redirectOf(
        setWishlistAction({ productId, wanted: true, path: "//evil.example" }),
      ),
    ).toBe(`/login?next=${encodeURIComponent("/account/wishlist")}`);
    expect(await isWishlisted(userId, productId)).toBe(false);
  });

  it("adds once however often it is sent, then removes", async () => {
    await signIn();
    const add = () => setWishlistAction({ productId, wanted: true, path });
    const results = await Promise.all([add(), add(), add()]);
    expect(results.every((result) => result.ok)).toBe(true);
    expect(
      await scalar("SELECT COUNT(*) FROM wishlist_items WHERE user_id = ?", [
        userId,
      ]),
    ).toBe(1);
    const wishlist = await getWishlist(userId, NOW);
    expect(wishlist.items.map((item) => item.id)).toEqual([productId]);

    const remove = () => setWishlistAction({ productId, wanted: false, path });
    expect(await remove()).toMatchObject({
      ok: true,
      data: { wishlisted: false },
    });
    expect(await remove()).toMatchObject({ ok: true });
    expect(await isWishlisted(userId, productId)).toBe(false);
  });

  it("refuses drafts, unknown products and junk", async () => {
    await signIn();
    const draft = await scalar(
      "SELECT id FROM products WHERE status = 'draft' LIMIT 1",
    );
    for (const id of [draft, 999_999, -1, Number.NaN]) {
      expect(
        await setWishlistAction({ productId: id, wanted: true, path }),
      ).toMatchObject({ ok: false });
    }
  });
});

describe("subscribeStockAction", () => {
  const send = (variantId: number | string, email: string) =>
    subscribeStockAction(null, form({ variantId: String(variantId), email }));
  const rows = () =>
    query<{ email: string; user_id: number | null; notified_at: Date | null }>(
      "SELECT * FROM stock_subscriptions ORDER BY id",
    );

  it("saves the normalised email of a visitor", async () => {
    const result = await send(soldOut, "  Khach@Example.COM ");
    expect(result).toMatchObject({
      ok: true,
      message: expect.stringContaining("khach@example.com"),
    });
    expect(await rows()).toMatchObject([
      { email: "khach@example.com", user_id: null, notified_at: null },
    ]);
  });

  it("keeps one pending row per variant and email, also when sent together", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => send(soldOut, "khach@example.com")),
    );
    expect(results.every((result) => result?.ok)).toBe(true);
    expect(await rows()).toHaveLength(1);
  });

  it("accepts a new request after the earlier one was sent", async () => {
    await send(soldOut, "khach@example.com");
    await query("UPDATE stock_subscriptions SET notified_at = NOW(3)");
    await send(soldOut, "khach@example.com");
    expect(await rows()).toHaveLength(2);
  });

  it("links the request to the signed-in customer", async () => {
    await signIn();
    await send(soldOut, EMAIL);
    expect(await rows()).toMatchObject([{ user_id: userId }]);
  });

  it("refuses variants in stock, hidden or unknown", async () => {
    expect(await send(inStock, "a@example.com")).toMatchObject({ ok: false });
    expect(await send(999_999, "a@example.com")).toMatchObject({ ok: false });
    const inactive = await scalar(
      "SELECT id FROM variants WHERE is_active = 0 LIMIT 1",
    );
    expect(await send(inactive, "a@example.com")).toMatchObject({ ok: false });
    expect(await rows()).toHaveLength(0);
  });

  it("explains a bad email and gives back what was typed", async () => {
    const result = await send(soldOut, "khong-phai-email");
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { email: [expect.any(String)] },
      values: { email: "khong-phai-email" },
    });
    expect(await send("abc", "a@example.com")).toMatchObject({ ok: false });
    expect(await rows()).toHaveLength(0);
  });

  it("caps how many requests one address can have waiting", async () => {
    const others = await query<{ id: number }>(
      "SELECT id FROM variants WHERE id <> ? LIMIT ?",
      [soldOut, MAX_PENDING_PER_EMAIL],
    );
    for (const { id } of others) {
      await query(
        "INSERT INTO stock_subscriptions (variant_id, email) VALUES (?, ?)",
        [id, "nhieu@example.com"],
      );
    }
    expect(await send(soldOut, "nhieu@example.com")).toMatchObject({
      ok: false,
      error: expect.stringContaining("quá nhiều"),
    });
    expect(await send(soldOut, "it@example.com")).toMatchObject({ ok: true });
  });
});
