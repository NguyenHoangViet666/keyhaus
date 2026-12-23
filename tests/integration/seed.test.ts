import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { compare } from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeDb } from "@/lib/db/client";
import { PRODUCT_ATTRIBUTE_KEYS } from "@/lib/domain/enums";
import { normalize, toBooleanModeQuery } from "@/lib/domain/text";

import {
  buildSeedData,
  DEMO_ACCOUNTS,
  DEMO_PASSWORD,
  KHACH_POINTS_BALANCE,
} from "../../scripts/seed/build";
import { runSeed } from "../../scripts/seed/index";
import {
  query,
  resetTestDatabase,
  scalar,
  tableCounts,
} from "./helpers/test-db";

// PLAN 9 Phase 1 DoD + PLAN 11: reset -> migrate -> seed on keyhaus_test,
// then check the counts and that the generated history is self-consistent.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let seededAt: Date;

beforeAll(async () => {
  await resetTestDatabase();
  seededAt = new Date();
  const result = await runSeed({ now: seededAt, writeImages: false });
  expect(result.status).toBe("seeded");
});

afterAll(async () => {
  await closeDb();
});

const khachId = () =>
  scalar("SELECT id FROM users WHERE email = ?", ["khach@keyhaus.local"]);

describe("Phase 1 DoD", () => {
  it("has at least 40 active products", async () => {
    expect(
      await scalar("SELECT COUNT(*) FROM products WHERE status = 'active'"),
    ).toBeGreaterThanOrEqual(40);
  });

  it("has at least 120 variants, also counting active products only", async () => {
    expect(
      await scalar("SELECT COUNT(*) FROM variants"),
    ).toBeGreaterThanOrEqual(120);
    expect(
      await scalar(
        `SELECT COUNT(*) FROM variants v JOIN products p ON p.id = v.product_id
          WHERE p.status = 'active'`,
      ),
    ).toBeGreaterThanOrEqual(120);
  });

  it("has the 4 demo accounts with their roles and the shared password", async () => {
    const rows = await query<{
      email: string;
      role: string;
      password_hash: string;
    }>(
      "SELECT email, role, password_hash FROM users WHERE email LIKE '%@keyhaus.local' ORDER BY id",
    );
    expect(rows.map((r) => [r.email, r.role])).toEqual([
      ["admin@keyhaus.local", "admin"],
      ["staff@keyhaus.local", "staff"],
      ["khach@keyhaus.local", "customer"],
      ["khach2@keyhaus.local", "customer"],
    ]);
    expect(DEMO_ACCOUNTS).toHaveLength(4);
    for (const row of rows) {
      expect(row.password_hash).toMatch(/^\$2[aby]\$12\$/); // bcrypt, cost 12
      expect(await compare(DEMO_PASSWORD, row.password_hash)).toBe(true);
    }
  });

  it("does not duplicate anything when the seed runs a second time", async () => {
    const before = await tableCounts();
    const again = await runSeed({ writeImages: false });
    expect(again.status).toBe("skipped");
    expect(await tableCounts()).toEqual(before);
    expect(before.products).toBeGreaterThan(0);
  });
});

describe("catalog", () => {
  it("has two-level categories: 6 roots, 4 keyboard sub-categories", async () => {
    const roots = await query<{ slug: string }>(
      "SELECT slug FROM categories WHERE parent_id IS NULL ORDER BY sort",
    );
    expect(roots.map((r) => r.slug)).toEqual([
      "ban-phim",
      "switch",
      "keycap",
      "ke-tay",
      "lot-chuot",
      "cap-phu-kien",
    ]);
    const children = await query<{ slug: string; parent: string }>(
      `SELECT c.slug, p.slug AS parent FROM categories c
         JOIN categories p ON p.id = c.parent_id ORDER BY c.sort`,
    );
    expect(children).toEqual([
      { slug: "ban-phim-60-65", parent: "ban-phim" },
      { slug: "ban-phim-75", parent: "ban-phim" },
      { slug: "ban-phim-tkl", parent: "ban-phim" },
      { slug: "ban-phim-full-size", parent: "ban-phim" },
    ]);
    expect(
      await scalar(
        `SELECT COUNT(*) FROM categories c JOIN categories p ON p.id = c.parent_id
          WHERE p.parent_id IS NOT NULL`,
      ),
    ).toBe(0);
  });

  it("uses the fictional brands", async () => {
    const brands = await query<{ name: string }>(
      "SELECT name FROM brands ORDER BY id",
    );
    expect(brands.map((b) => b.name)).toEqual([
      "Ferrum Labs",
      "Nordkey",
      "Kitsune Works",
      "Slate & Co.",
      "Mono Supply",
      "Pebble Audio",
    ]);
  });

  it("covers the product mix of PLAN 11", async () => {
    const byCategory = await query<{ root: string; n: number }>(
      `SELECT COALESCE(parent.slug, c.slug) AS root, COUNT(*) AS n
         FROM products p
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN categories parent ON parent.id = c.parent_id
        WHERE p.status = 'active'
        GROUP BY root`,
    );
    const counts = Object.fromEntries(
      byCategory.map((r) => [r.root, Number(r.n)]),
    );
    expect(counts["ban-phim"]).toBe(24);
    expect(counts.switch).toBe(6);
    expect(counts.keycap).toBe(5);
    expect(counts["ke-tay"]).toBe(3);
    expect(counts["lot-chuot"]).toBe(4);
    expect(
      await scalar("SELECT COUNT(*) FROM products WHERE status = 'draft'"),
    ).toBe(1);
  });

  it("prices active variants between 150.000₫ and 4.500.000₫, in whole VND", async () => {
    const [range] = await query<{ lo: number; hi: number }>(
      "SELECT MIN(price) AS lo, MAX(price) AS hi FROM variants WHERE is_active = 1",
    );
    expect(range).toEqual({ lo: 150_000, hi: 4_500_000 });
    expect(
      await scalar(
        "SELECT COUNT(*) FROM variants WHERE compare_at_price IS NOT NULL AND compare_at_price <= price",
      ),
    ).toBe(0);
  });

  it("has one fully sold-out product and several partly sold-out ones", async () => {
    const stock = await query<{
      slug: string;
      total: number;
      zero: number;
      n: number;
    }>(
      `SELECT p.slug, SUM(v.stock) AS total, SUM(v.stock = 0) AS zero, COUNT(*) AS n
         FROM products p JOIN variants v ON v.product_id = p.id
        WHERE p.status = 'active' AND v.is_active = 1
        GROUP BY p.slug`,
    );
    const soldOut = stock.filter((s) => Number(s.total) === 0);
    expect(soldOut.map((s) => s.slug)).toEqual(["mono-supply-m60-lite"]);
    const partly = stock.filter(
      (s) => Number(s.zero) > 0 && Number(s.total) > 0,
    );
    expect(partly.length).toBeGreaterThanOrEqual(3);
  });

  it("caches min/max price from active variants", async () => {
    const mismatches = await query(
      `SELECT p.id FROM products p
         JOIN (SELECT product_id, MIN(price) lo, MAX(price) hi FROM variants
                WHERE is_active = 1 GROUP BY product_id) v ON v.product_id = p.id
        WHERE p.min_price <> v.lo OR p.max_price <> v.hi`,
    );
    expect(mismatches).toEqual([]);
  });

  it("only uses the filter attribute keys of PLAN 5.2", async () => {
    const keys = await query<{ attr_key: string }>(
      "SELECT DISTINCT attr_key FROM product_attributes",
    );
    for (const { attr_key } of keys) {
      expect(PRODUCT_ATTRIBUTE_KEYS).toContain(attr_key);
    }
    const layouts = await query<{ attr_value: string }>(
      "SELECT DISTINCT attr_value FROM product_attributes WHERE attr_key = 'layout' ORDER BY attr_value",
    );
    expect(layouts.map((l) => l.attr_value).sort()).toEqual(
      ["60%", "65%", "75%", "Full", "TKL"].sort(),
    );
  });

  it("keeps specs as {group, label, value} rows", async () => {
    const rows = await query<{ specs: Array<Record<string, string>> | string }>(
      "SELECT specs FROM products",
    );
    for (const { specs } of rows) {
      const list = typeof specs === "string" ? JSON.parse(specs) : specs;
      expect(list.length).toBeGreaterThan(0);
      for (const spec of list) {
        expect(Object.keys(spec).sort()).toEqual(["group", "label", "value"]);
      }
    }
  });

  it("stores search_text accent-free and lowercase, and the FULLTEXT index finds 'ban phim'", async () => {
    const rows = await query<{ search_text: string }>(
      "SELECT search_text FROM products",
    );
    for (const { search_text } of rows) {
      expect(search_text).toBe(normalize(search_text));
      expect(search_text).not.toMatch(
        /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/,
      );
    }
    // An unaccented query finds every active keyboard (PLAN 6.12).
    const found = await query<{ slug: string }>(
      `SELECT slug FROM products
        WHERE status = 'active' AND MATCH(search_text) AGAINST (? IN BOOLEAN MODE)`,
      [toBooleanModeQuery("ban phim")],
    );
    const keyboards = await query<{ slug: string }>(
      `SELECT p.slug FROM products p JOIN categories c ON c.id = p.category_id
         JOIN categories root ON root.id = c.parent_id
        WHERE p.status = 'active' AND root.slug = 'ban-phim'`,
    );
    expect(keyboards).toHaveLength(24);
    expect(found.map((p) => p.slug)).toEqual(
      expect.arrayContaining(keyboards.map((k) => k.slug)),
    );
    // Accented input normalises to the same query.
    expect(toBooleanModeQuery("Bàn PHÍM")).toBe(toBooleanModeQuery("ban phim"));
  });

  it("points every product image to an SVG in public/seed", async () => {
    const images = await query<{ url: string }>(
      "SELECT url FROM product_images",
    );
    expect(images.length).toBeGreaterThan(80);
    for (const { url } of images) {
      expect(url).toMatch(/^\/seed\/[a-z0-9-]+\.svg$/);
      expect(existsSync(path.join(process.cwd(), "public", url))).toBe(true);
    }
    expect(
      await scalar(
        "SELECT COUNT(*) FROM products p WHERE NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id)",
      ),
    ).toBe(0);
  });

  it("ships committed SVGs that match what the generator produces", async () => {
    // The pictures are committed (Next serves only files present at build time),
    // so a generator change without `npm run db:reset` must not slip through.
    const { images } = await buildSeedData({
      now: seededAt,
      warehouseProvinceCode: "HY",
    });
    for (const image of images) {
      const file = path.join(process.cwd(), "public", "seed", image.file);
      expect(existsSync(file), image.file).toBe(true);
      expect(readFileSync(file, "utf8"), image.file).toBe(image.svg);
    }
    const banners = await query<{ image_url: string }>(
      "SELECT image_url FROM banners",
    );
    for (const { image_url } of banners) {
      expect(
        existsSync(path.join(process.cwd(), "public", image_url)),
        image_url,
      ).toBe(true);
    }
  });

  it("leaves the wards table empty (PLAN 6.8)", async () => {
    expect(await scalar("SELECT COUNT(*) FROM wards")).toBe(0);
  });
});

describe("inventory", () => {
  it("matches every variant's stock with its inventory movements", async () => {
    const mismatches = await query(
      `SELECT v.sku, v.stock, COALESCE(SUM(m.delta), 0) AS moved
         FROM variants v LEFT JOIN inventory_movements m ON m.variant_id = v.id
        GROUP BY v.id HAVING v.stock <> moved`,
    );
    expect(mismatches).toEqual([]);
  });

  it("ends every variant's movement log on its current stock", async () => {
    const mismatches = await query(
      `SELECT v.sku FROM variants v
         JOIN inventory_movements m ON m.id = (
           SELECT id FROM inventory_movements WHERE variant_id = v.id
            ORDER BY created_at DESC, id DESC LIMIT 1)
        WHERE m.stock_after <> v.stock`,
    );
    expect(mismatches).toEqual([]);
  });

  it("logs one order movement per ordered variant and restores cancelled orders", async () => {
    const orderMismatch = await query(
      `SELECT o.code FROM orders o
         JOIN (SELECT order_id, variant_id, SUM(quantity) q FROM order_items GROUP BY order_id, variant_id) i
           ON i.order_id = o.id
         LEFT JOIN inventory_movements m
           ON m.ref_type = 'order' AND m.ref_id = o.id AND m.variant_id = i.variant_id AND m.reason = 'order'
        WHERE m.id IS NULL OR m.delta <> -i.q`,
    );
    expect(orderMismatch).toEqual([]);
    const cancelMismatch = await query(
      `SELECT o.code FROM orders o
         JOIN (SELECT order_id, variant_id, SUM(quantity) q FROM order_items GROUP BY order_id, variant_id) i
           ON i.order_id = o.id
         LEFT JOIN inventory_movements m
           ON m.ref_id = o.id AND m.variant_id = i.variant_id AND m.reason = 'order_cancel'
        WHERE o.status = 'cancelled' AND (m.id IS NULL OR m.delta <> i.q)`,
    );
    expect(cancelMismatch).toEqual([]);
  });
});

describe("order history", () => {
  it("has about 60 orders spread over the last 30 days", async () => {
    expect(await scalar("SELECT COUNT(*) FROM orders")).toBe(60);
    const [span] = await query<{ oldest: Date; newest: Date; days: number }>(
      "SELECT MIN(placed_at) AS oldest, MAX(placed_at) AS newest, COUNT(DISTINCT DATE(placed_at)) AS days FROM orders",
    );
    expect(span?.oldest.getTime()).toBeGreaterThan(
      seededAt.getTime() - 31 * DAY,
    );
    expect(span?.newest.getTime()).toBeLessThanOrEqual(seededAt.getTime());
    expect(Number(span?.days)).toBeGreaterThanOrEqual(15);
    const statuses = await query<{ status: string }>(
      "SELECT DISTINCT status FROM orders",
    );
    expect(statuses.map((s) => s.status).sort()).toEqual(
      [
        "cancelled",
        "completed",
        "confirmed",
        "delivered",
        "pending",
        "pending_payment",
        "shipping",
      ].sort(),
    );
  });

  it("uses public order codes KHyyMMdd-XXXXX", async () => {
    const codes = await query<{ code: string }>("SELECT code FROM orders");
    for (const { code } of codes) {
      expect(code).toMatch(/^KH\d{6}-[2-9A-HJ-NP-Z]{5}$/);
    }
  });

  it("keeps money consistent: lines, coupon, points, shipping, total", async () => {
    const orders = await query<{
      code: string;
      subtotal: number;
      discount_total: number;
      points_used: number;
      points_discount: number;
      shipping_fee: number;
      total: number;
      points_earned: number;
      line_sum: number;
    }>(
      `SELECT o.code, o.subtotal, o.discount_total, o.points_used, o.points_discount,
              o.shipping_fee, o.total, o.points_earned,
              (SELECT SUM(line_total) FROM order_items i WHERE i.order_id = o.id) AS line_sum
         FROM orders o`,
    );
    for (const o of orders) {
      const afterCoupon = o.subtotal - o.discount_total;
      expect(Number(o.line_sum), o.code).toBe(o.subtotal);
      expect(o.total, o.code).toBe(
        afterCoupon - o.points_discount + o.shipping_fee,
      );
      expect(o.points_discount, o.code).toBe(o.points_used * 100);
      expect(o.points_earned, o.code).toBe(
        Math.floor((afterCoupon - o.points_discount) / 10_000),
      );
      if (afterCoupon >= 1_000_000) expect(o.shipping_fee, o.code).toBe(0);
      expect(o.points_discount * 2, o.code).toBeLessThanOrEqual(afterCoupon);
    }
  });

  it("records a status timeline that starts at placing and ends at the current status", async () => {
    const orders = await query<{
      id: number;
      code: string;
      status: string;
      payment_method: string;
    }>("SELECT id, code, status, payment_method FROM orders");
    for (const order of orders) {
      const events = await query<{
        from_status: string | null;
        to_status: string;
      }>(
        "SELECT from_status, to_status FROM order_events WHERE order_id = ? ORDER BY created_at, id",
        [order.id],
      );
      expect(events[0]?.from_status, order.code).toBeNull();
      expect(events[0]?.to_status, order.code).toBe(
        order.payment_method === "vnpay" ? "pending_payment" : "pending",
      );
      expect(events[events.length - 1]?.to_status, order.code).toBe(
        order.status,
      );
      for (let i = 1; i < events.length; i += 1) {
        expect(events[i]?.from_status, order.code).toBe(
          events[i - 1]?.to_status,
        );
      }
    }
  });

  it("logs every staff/admin status change in audit_logs", async () => {
    const missing = await query(
      `SELECT e.id FROM order_events e
        WHERE e.actor_id IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM audit_logs a
           WHERE a.action = 'order.status_change' AND a.entity_type = 'order'
             AND a.entity_id = CAST(e.order_id AS CHAR) AND a.actor_id = e.actor_id
             AND a.created_at = e.created_at)`,
    );
    expect(missing).toEqual([]);
  });

  it("pays COD orders on delivery and VNPay orders through a payment row", async () => {
    expect(
      await scalar(
        "SELECT COUNT(*) FROM orders WHERE payment_method = 'cod' AND status IN ('delivered','completed') AND payment_status <> 'paid'",
      ),
    ).toBe(0);
    expect(
      await scalar(
        "SELECT COUNT(*) FROM orders o WHERE payment_method = 'vnpay' AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.amount = o.total)",
      ),
    ).toBe(0);
    expect(
      await scalar(
        "SELECT COUNT(*) FROM orders WHERE payment_method = 'vnpay' AND payment_expires_at IS NULL",
      ),
    ).toBe(0);
  });

  it("counts sold units of delivered/completed orders in products.sold_count", async () => {
    const mismatches = await query(
      `SELECT p.slug FROM products p
         LEFT JOIN (SELECT i.product_id, SUM(i.quantity) q FROM order_items i
                      JOIN orders o ON o.id = i.order_id
                     WHERE o.status IN ('delivered','completed') GROUP BY i.product_id) s
           ON s.product_id = p.id
        WHERE p.sold_count <> COALESCE(s.q, 0)`,
    );
    expect(mismatches).toEqual([]);
  });
});

describe("points", () => {
  it("matches every balance with the ledger", async () => {
    const mismatches = await query(
      `SELECT u.email FROM users u
         LEFT JOIN (SELECT user_id, SUM(delta) s FROM point_ledger GROUP BY user_id) l ON l.user_id = u.id
        WHERE u.points_balance <> COALESCE(l.s, 0)`,
    );
    expect(mismatches).toEqual([]);
    const lastRows = await query(
      `SELECT u.email FROM users u
         JOIN point_ledger l ON l.id = (SELECT id FROM point_ledger WHERE user_id = u.id
                                          ORDER BY created_at DESC, id DESC LIMIT 1)
        WHERE l.balance_after <> u.points_balance`,
    );
    expect(lastRows).toEqual([]);
  });

  it("credits points only for delivered orders", async () => {
    expect(
      await scalar(
        `SELECT COUNT(*) FROM point_ledger l JOIN orders o ON o.id = l.order_id
          WHERE l.reason = 'order_earned' AND o.status NOT IN ('delivered','completed')`,
      ),
    ).toBe(0);
    expect(
      await scalar(
        `SELECT COUNT(*) FROM orders o WHERE o.status IN ('delivered','completed') AND o.points_earned > 0
           AND NOT EXISTS (SELECT 1 FROM point_ledger l WHERE l.order_id = o.id AND l.reason = 'order_earned' AND l.delta = o.points_earned)`,
      ),
    ).toBe(0);
  });
});

describe("marketing", () => {
  it("runs one flash sale ending 6 hours after seeding and schedules another", async () => {
    const sales = await query<{ id: number; starts_at: Date; ends_at: Date }>(
      "SELECT id, starts_at, ends_at FROM flash_sales WHERE is_active = 1 ORDER BY starts_at",
    );
    expect(sales).toHaveLength(2);
    const [running, upcoming] = sales;
    expect(running?.starts_at.getTime()).toBeLessThanOrEqual(
      seededAt.getTime(),
    );
    expect(
      Math.abs(
        (running?.ends_at.getTime() ?? 0) - (seededAt.getTime() + 6 * HOUR),
      ),
    ).toBeLessThan(1000);
    expect(upcoming?.starts_at.getTime()).toBeGreaterThan(seededAt.getTime());
  });

  it("keeps flash-sale sold counts equal to non-cancelled flash order lines", async () => {
    const mismatches = await query(
      `SELECT f.id FROM flash_sale_items f
         LEFT JOIN (SELECT i.flash_sale_item_id id, SUM(i.quantity) q FROM order_items i
                      JOIN orders o ON o.id = i.order_id
                     WHERE o.status <> 'cancelled' AND i.flash_sale_item_id IS NOT NULL
                     GROUP BY i.flash_sale_item_id) s ON s.id = f.id
        WHERE f.sold <> COALESCE(s.q, 0) OR f.sold > f.quota`,
    );
    expect(mismatches).toEqual([]);
    expect(
      await scalar("SELECT SUM(sold) FROM flash_sale_items"),
    ).toBeGreaterThan(0);
    // Never more than 2 units at the flash price per order (PLAN 6.1).
    expect(
      await scalar(
        `SELECT COUNT(*) FROM (SELECT order_id, flash_sale_item_id, SUM(quantity) q FROM order_items
                                WHERE flash_sale_item_id IS NOT NULL GROUP BY order_id, flash_sale_item_id) t
          WHERE t.q > 2`,
      ),
    ).toBe(0);
  });

  it("has the 5 demo coupons with usage counts matching their redemptions", async () => {
    const coupons = await query<{
      code: string;
      used_count: number;
      usage_limit: number | null;
      ends_at: Date;
      redeemed: number;
    }>(
      `SELECT c.code, c.used_count, c.usage_limit, c.ends_at,
              (SELECT COUNT(*) FROM coupon_redemptions r WHERE r.coupon_id = c.id AND r.reverted_at IS NULL) AS redeemed
         FROM coupons c ORDER BY c.code`,
    );
    expect(coupons.map((c) => c.code)).toEqual([
      "CHAOBAN",
      "FREESHIP",
      "GIAM50K",
      "HETHAN",
      "HETLUOT",
    ]);
    for (const coupon of coupons)
      expect(coupon.used_count, coupon.code).toBe(Number(coupon.redeemed));
    const byCode = Object.fromEntries(coupons.map((c) => [c.code, c]));
    expect(byCode.HETHAN?.ends_at.getTime()).toBeLessThan(seededAt.getTime());
    expect(byCode.HETLUOT?.used_count).toBe(byCode.HETLUOT?.usage_limit);
    expect(
      await scalar(
        `SELECT COUNT(*) FROM coupon_redemptions r JOIN orders o ON o.id = r.order_id
          WHERE (o.status = 'cancelled') <> (r.reverted_at IS NOT NULL)`,
      ),
    ).toBe(0);
  });

  it("has 2 hero banners and 1 strip banner", async () => {
    const rows = await query<{ placement: string; n: number }>(
      "SELECT placement, COUNT(*) AS n FROM banners WHERE is_active = 1 GROUP BY placement ORDER BY placement",
    );
    expect(rows.map((r) => [r.placement, Number(r.n)])).toEqual([
      ["home_hero", 2],
      ["home_strip", 1],
    ]);
  });
});

describe("reviews and questions", () => {
  it("has 30 reviews, each backed by a delivered order of that product", async () => {
    expect(await scalar("SELECT COUNT(*) FROM reviews")).toBe(30);
    expect(
      await scalar(
        `SELECT COUNT(*) FROM reviews r WHERE NOT EXISTS (
           SELECT 1 FROM orders o JOIN order_items i ON i.order_id = o.id
            WHERE o.id = r.order_id AND o.user_id = r.user_id AND i.product_id = r.product_id
              AND o.status IN ('delivered','completed') AND r.created_at > o.delivered_at)`,
      ),
    ).toBe(0);
  });

  it("caches rating average and count from published reviews", async () => {
    const mismatches = await query(
      `SELECT p.slug FROM products p
         LEFT JOIN (SELECT product_id, COUNT(*) n, ROUND(AVG(rating), 1) a FROM reviews
                     WHERE status = 'published' GROUP BY product_id) r ON r.product_id = p.id
        WHERE p.rating_count <> COALESCE(r.n, 0) OR p.rating_avg <> COALESCE(r.a, 0)`,
    );
    expect(mismatches).toEqual([]);
  });

  it("has 10 questions, 7 answered and public", async () => {
    expect(await scalar("SELECT COUNT(*) FROM product_questions")).toBe(10);
    expect(
      await scalar(
        "SELECT COUNT(*) FROM product_questions WHERE answer IS NOT NULL AND status = 'published' AND answered_by IS NOT NULL",
      ),
    ).toBe(7);
    expect(
      await scalar(
        "SELECT COUNT(*) FROM product_questions WHERE answer IS NULL AND status = 'pending'",
      ),
    ).toBe(3);
  });
});

describe("demo customers", () => {
  it("gives khach@ 5 orders in 5 statuses, 350 points, 2 addresses, 2 reviews, 1 return", async () => {
    const id = await khachId();
    const statuses = await query<{ status: string }>(
      "SELECT status FROM orders WHERE user_id = ? ORDER BY placed_at",
      [id],
    );
    expect(statuses.map((s) => s.status).sort()).toEqual([
      "cancelled",
      "completed",
      "delivered",
      "pending",
      "shipping",
    ]);
    expect(
      await scalar("SELECT points_balance FROM users WHERE id = ?", [id]),
    ).toBe(KHACH_POINTS_BALANCE);
    const addresses = await query<{ is_default: number }>(
      "SELECT is_default FROM addresses WHERE user_id = ?",
      [id],
    );
    expect(addresses).toHaveLength(2);
    expect(addresses.filter((a) => a.is_default === 1)).toHaveLength(1);
    expect(
      await scalar("SELECT COUNT(*) FROM reviews WHERE user_id = ?", [id]),
    ).toBe(2);

    const returns = await query<{
      status: string;
      order_status: string;
      delivered_at: Date;
      created_at: Date;
      qty: number;
      bought: number;
    }>(
      `SELECT r.status, o.status AS order_status, o.delivered_at, r.created_at,
              ri.quantity AS qty, oi.quantity AS bought
         FROM return_requests r
         JOIN orders o ON o.id = r.order_id
         JOIN return_items ri ON ri.return_request_id = r.id
         JOIN order_items oi ON oi.id = ri.order_item_id
        WHERE r.user_id = ?`,
      [id],
    );
    expect(returns).toHaveLength(1);
    const [request] = returns;
    expect(request?.status).toBe("requested");
    expect(request?.order_status).toBe("delivered");
    expect(
      (request?.created_at.getTime() ?? 0) -
        (request?.delivered_at.getTime() ?? 0),
    ).toBeLessThan(7 * DAY);
    expect(request?.qty).toBeLessThanOrEqual(request?.bought ?? 0);
  });

  it("leaves khach2@ with no orders, no cart and no addresses", async () => {
    const id = await scalar("SELECT id FROM users WHERE email = ?", [
      "khach2@keyhaus.local",
    ]);
    expect(
      await scalar("SELECT COUNT(*) FROM orders WHERE user_id = ?", [id]),
    ).toBe(0);
    expect(
      await scalar(
        "SELECT COUNT(*) FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.user_id = ?",
        [id],
      ),
    ).toBe(0);
    expect(
      await scalar("SELECT COUNT(*) FROM addresses WHERE user_id = ?", [id]),
    ).toBe(0);
    expect(
      await scalar("SELECT points_balance FROM users WHERE id = ?", [id]),
    ).toBe(0);
  });

  it("gives every other user exactly one default address when they have any", async () => {
    expect(
      await scalar(
        `SELECT COUNT(*) FROM (SELECT user_id, SUM(is_default) d FROM addresses GROUP BY user_id) t WHERE t.d <> 1`,
      ),
    ).toBe(0);
  });
});
