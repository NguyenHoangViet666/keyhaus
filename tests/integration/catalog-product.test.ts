import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { FlashSaleStrip } from "@/components/catalog/flash-sale";
import {
  selectBrands,
  selectCategoryTree,
  selectCompare,
  selectFlashSales,
  selectHome,
  selectProduct,
  selectQuestions,
  selectRelated,
  selectReviews,
  selectSitemap,
} from "@/lib/data/catalog-queries";
import { selectCards } from "@/lib/data/product-cards";
import { closeDb } from "@/lib/db/client";
import { resolveVariantPrice } from "@/lib/domain/pricing";
import { purchaseMode } from "@/lib/domain/stock";

import { runSeed } from "../../scripts/seed/index";
import { query, resetTestDatabase, scalar } from "./helpers/test-db";
import { createTestUser } from "./helpers/users";

// PLAN 8.1: what the home, product, flash-sale and compare pages read.

const NOW = new Date("2026-12-20T03:00:00Z");
const HOUR = 3_600_000;

beforeAll(async () => {
  await resetTestDatabase();
  await runSeed({ now: NOW, writeImages: false });
});

afterAll(async () => {
  await closeDb();
});

const productId = (slug: string) =>
  scalar("SELECT id FROM products WHERE slug = ?", [slug]);

describe("selectProduct", () => {
  it("returns the product with active variants only", async () => {
    const product = await selectProduct("nordkey-n60-air", NOW);
    expect(product).toMatchObject({
      brand: { slug: "nordkey" },
      category: { parent: { slug: "ban-phim" } },
    });
    const skus = product!.variants.map((variant) => variant.sku);
    expect(skus).not.toContain("NK-N60A-GBR-BK");
    expect(
      await scalar("SELECT is_active FROM variants WHERE sku = ?", [
        "NK-N60A-GBR-BK",
      ]),
    ).toBe(0);
    for (const variant of product!.variants) {
      expect(product!.images[variant.imageIndex!]).toBeDefined();
    }
  });

  it("DoD: a sold-out variant switches the page to 'Báo khi có hàng'", async () => {
    const [row] = await query<{ slug: string; sku: string }>(
      `SELECT p.slug, v.sku FROM variants v JOIN products p ON p.id = v.product_id
        WHERE v.is_active AND v.stock = 0 AND p.status = 'active'
          AND EXISTS (SELECT 1 FROM variants o WHERE o.product_id = p.id AND o.stock > 0)
        LIMIT 1`,
    );
    const product = await selectProduct(row!.slug, NOW);
    const soldOut = product!.variants.find((item) => item.sku === row!.sku)!;
    expect(purchaseMode(soldOut.stock)).toBe("notify");
    const other = product!.variants.find((item) => item.inStock)!;
    expect(purchaseMode(other.stock)).toBe("buy");
  });

  it("only tells the exact stock when it is low", async () => {
    const slugs = await query<{ slug: string }>(
      "SELECT slug FROM products WHERE status = 'active'",
    );
    for (const { slug } of slugs) {
      const product = await selectProduct(slug, NOW);
      for (const { sku, stock } of product!.variants) {
        const real = await scalar("SELECT stock FROM variants WHERE sku = ?", [
          sku,
        ]);
        expect(stock.left).toBe(real > 0 && real <= 5 ? real : null);
      }
      expect(JSON.stringify(product)).not.toContain("weightG");
    }
  });

  it("hides drafts and unknown slugs", async () => {
    expect(await selectProduct("ferrum-labs-f60-prototype", NOW)).toBeNull();
    expect(await selectProduct("khong-co", NOW)).toBeNull();
  });
});

describe("flash sales", () => {
  it("prices a running sale, then goes back to normal after it ends", async () => {
    const { sales } = await selectFlashSales(NOW);
    const running = sales.find((sale) => sale.startsAt <= NOW.getTime())!;
    const item = running.items.find((entry) => entry.sold < entry.quota)!;

    const during = await selectProduct(item.slug, NOW);
    const variant = during!.variants.find((entry) => entry.sku === item.sku)!;
    expect(resolveVariantPrice(variant, variant.offer, NOW.getTime())).toEqual({
      unitPrice: item.salePrice,
      originalPrice: item.price,
      flashSaleItemId: item.id,
    });
    // The page cached now shows the right price later without a new read.
    expect(
      resolveVariantPrice(variant, variant.offer, running.endsAt).unitPrice,
    ).toBe(item.price);

    const later = new Date(running.endsAt);
    const after = await selectProduct(item.slug, later);
    const afterOffer = after!.variants.find(
      (entry) => entry.sku === item.sku,
    )!.offer;
    expect(afterOffer?.flashSaleItemId).not.toBe(item.id);
    expect(
      (await selectFlashSales(later)).sales.map((sale) => sale.id),
    ).not.toContain(running.id);
  });

  it("has a second photo to show on hover, like every product card", async () => {
    const { sales, asOf } = await selectFlashSales(NOW);
    const photos = async (productId: number) =>
      (
        await query<{ url: string }>(
          "SELECT url FROM product_images WHERE product_id = ?",
          [productId],
        )
      ).map((row) => row.url);
    for (const item of sales.flatMap((sale) => sale.items)) {
      const all = await photos(item.productId);
      expect(all).toContain(item.image?.url);
      if (all.length < 2) expect(item.hoverImage).toBeNull();
      else {
        expect(all).toContain(item.hoverImage?.url);
        expect(item.hoverImage?.url).not.toBe(item.image?.url);
      }
    }
    const [sale] = sales;
    const withTwo = sale!.items.filter((item) => item.hoverImage);
    expect(withTwo.length).toBeGreaterThan(0);
    const html = renderToStaticMarkup(
      createElement(FlashSaleStrip, {
        sales: [{ ...sale!, items: withTwo.slice(0, 1) }],
        asOf,
      }),
    );
    expect(html.match(/<img /g)).toHaveLength(2);
    expect(html).toContain("group-hover:opacity-100");
  });

  it("lists running and upcoming sales, soonest first", async () => {
    const { sales } = await selectFlashSales(NOW);
    expect(sales.length).toBeGreaterThanOrEqual(2);
    expect(sales[0]!.startsAt).toBeLessThanOrEqual(NOW.getTime());
    expect(sales[1]!.startsAt).toBeGreaterThan(NOW.getTime());
  });

  it("puts the sale price on the card and drops it once the quota is gone", async () => {
    const { sales } = await selectFlashSales(NOW);
    const items = sales[0]!.items;
    const cards = await selectCards(
      items.map((item) => item.productId),
      NOW,
    );
    const discounted = cards.filter((card) => card.flash !== null);
    expect(discounted.length).toBeGreaterThan(0);
    for (const card of discounted) {
      expect(card.flash!.price).toBeLessThan(card.price.price);
    }

    const target = discounted[0]!;
    const own = items.filter((item) => item.productId === target.id);
    await query("UPDATE flash_sale_items SET sold = quota WHERE id IN (?)", [
      own.map((item) => item.id),
    ]);
    const [soldOut] = await selectCards([target.id], NOW);
    expect(soldOut!.flash?.endsAt ?? null).not.toBe(sales[0]!.endsAt);
    for (const item of own) {
      await query("UPDATE flash_sale_items SET sold = ? WHERE id = ?", [
        item.sold,
        item.id,
      ]);
    }
  });

  it("ignores a sale that is switched off", async () => {
    await query("UPDATE flash_sales SET is_active = 0");
    expect((await selectFlashSales(NOW)).sales).toEqual([]);
    const home = await selectHome(NOW);
    expect(home.bestSellers.every((card) => card.flash === null)).toBe(true);
    await query("UPDATE flash_sales SET is_active = 1");
  });
});

describe("cards", () => {
  it("keep the requested order and skip what is not on sale", async () => {
    const draft = await productId("ferrum-labs-f60-prototype");
    const a = await productId("nordkey-n75");
    const b = await productId("kitsune-works-kit-75");
    const cards = await selectCards([b, draft, 999_999, a, b], NOW);
    expect(cards.map((card) => card.id)).toEqual([b, a]);
    expect(await selectCards([], NOW)).toEqual([]);
  });

  it("show products.min_price as the everyday price", async () => {
    const rows = await query<{
      id: number;
      min_price: number;
      max_price: number;
    }>("SELECT id, min_price, max_price FROM products WHERE status = 'active'");
    const cards = await selectCards(
      rows.map((row) => row.id),
      NOW,
    );
    expect(cards).toHaveLength(rows.length);
    for (const row of rows) {
      expect(cards.find((card) => card.id === row.id)!.price).toMatchObject({
        price: row.min_price,
        from: row.max_price > row.min_price,
      });
    }
  });
});

describe("home", () => {
  it("has banners, categories, products in stock and brands", async () => {
    const home = await selectHome(NOW);
    expect(home.hero).toHaveLength(2);
    expect(home.strip).not.toBeNull();
    expect(home.bestSellers).toHaveLength(8);
    expect(home.newArrivals).toHaveLength(8);
    for (const card of [...home.bestSellers, ...home.newArrivals]) {
      expect(card.inStock).toBe(true);
    }
    expect(home.brands).toHaveLength(6);
    expect(
      home.categories.reduce((sum, item) => sum + item.productCount, 0),
    ).toBe(
      await scalar("SELECT COUNT(*) FROM products WHERE status = 'active'"),
    );
  });

  it("respects the banner schedule", async () => {
    await query(
      "UPDATE banners SET starts_at = ?, ends_at = ? WHERE placement = 'home_strip'",
      [new Date(NOW.getTime() + HOUR), new Date(NOW.getTime() + 2 * HOUR)],
    );
    const at = async (offset: number) =>
      (await selectHome(new Date(NOW.getTime() + offset))).strip;
    expect(await at(0)).toBeNull();
    expect(await at(HOUR)).not.toBeNull();
    expect(await at(2 * HOUR)).toBeNull();
    await query(
      "UPDATE banners SET starts_at = NULL, ends_at = NULL WHERE placement = 'home_strip'",
    );
  });
});

describe("reviews and questions", () => {
  let target: number;

  beforeAll(async () => {
    target = await productId("nordkey-n75");
    await query("DELETE FROM reviews WHERE product_id = ?", [target]);
    const order = await scalar("SELECT id FROM orders LIMIT 1");
    // 7 published (5,5,5,4,4,2,1) and one hidden.
    const ratings = [5, 5, 5, 4, 4, 2, 1, 3];
    for (const [index, rating] of ratings.entries()) {
      const user = await createTestUser({
        email: `review${index}@example.com`,
        fullName: "Trần Văn Bình",
      });
      await query(
        `INSERT INTO reviews (product_id, user_id, order_id, rating, title, body, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'Nội dung', ?, ?, ?)`,
        [
          target,
          user,
          order,
          rating,
          `Đánh giá ${index}`,
          rating === 3 ? "hidden" : "published",
          new Date(NOW.getTime() - index * HOUR),
          NOW,
        ],
      );
    }
  }, 60_000);

  it("pages by 5, newest first, without hidden reviews", async () => {
    const first = await selectReviews(target, { stars: null, page: 1 });
    expect(first).toMatchObject({
      total: 7,
      page: 1,
      totalPages: 2,
      perStar: [1, 1, 0, 2, 3],
    });
    expect(first.items.map((item) => item.title)).toEqual(
      [0, 1, 2, 3, 4].map((index) => `Đánh giá ${index}`),
    );
    const second = await selectReviews(target, { stars: null, page: 9 });
    expect(second.page).toBe(2);
    expect(second.items).toHaveLength(2);
  });

  it("filters by stars and masks the reviewer's name", async () => {
    const four = await selectReviews(target, { stars: 4, page: 1 });
    expect(four).toMatchObject({ total: 2, totalPages: 1 });
    expect(four.items.every((item) => item.rating === 4)).toBe(true);
    expect(four.items[0]!.author).toBe("Bình T.");
    expect(JSON.stringify(four)).not.toContain("Trần Văn Bình");
    expect(await selectReviews(target, { stars: 3, page: 1 })).toMatchObject({
      total: 0,
      items: [],
    });
  });

  it("shows only published, answered questions", async () => {
    const [row] = await query<{ product_id: number }>(
      "SELECT product_id FROM product_questions WHERE status = 'published' LIMIT 1",
    );
    const questions = await selectQuestions(row!.product_id);
    expect(questions.length).toBe(
      await scalar(
        `SELECT COUNT(*) FROM product_questions
          WHERE product_id = ? AND status = 'published' AND answer IS NOT NULL`,
        [row!.product_id],
      ),
    );
    const [pending] = await query<{ product_id: number; id: number }>(
      "SELECT product_id, id FROM product_questions WHERE status = 'pending' LIMIT 1",
    );
    expect(
      (await selectQuestions(pending!.product_id)).map((item) => item.id),
    ).not.toContain(pending!.id);
  });
});

describe("related, compare, navigation, sitemap", () => {
  it("relates products of the same category, never itself", async () => {
    const product = (await selectProduct("nordkey-n75", NOW))!;
    const related = await selectRelated(
      { id: product.id, categoryId: product.category.id },
      NOW,
    );
    expect(related).toHaveLength(4);
    for (const card of related) {
      expect(card.id).not.toBe(product.id);
      expect(
        await scalar("SELECT category_id FROM products WHERE id = ?", [
          card.id,
        ]),
      ).toBe(product.category.id);
    }
  });

  it("compares at most 3 products and flags the rows that differ", async () => {
    const ids = await Promise.all(
      [
        "nordkey-n75",
        "kitsune-works-kit-75",
        "ferrum-labs-f75-pro",
        "pebble-audio-hush-75",
      ].map(productId),
    );
    const compare = await selectCompare(ids, NOW);
    expect(compare.products.map((item) => item.id)).toEqual(ids.slice(0, 3));
    const rows = compare.groups.flatMap((group) => group.rows);
    expect(rows.some((row) => row.different)).toBe(true);
    expect(rows.some((row) => !row.different)).toBe(true);
    expect(rows.every((row) => row.values.length === 3)).toBe(true);
    expect(await selectCompare([], NOW)).toMatchObject({
      products: [],
      groups: [],
    });
  });

  it("leaves inactive categories out of the menu and the sitemap", async () => {
    const before = await selectCategoryTree();
    const [first] = before;
    await query("UPDATE categories SET is_active = 0 WHERE id = ?", [
      first!.id,
    ]);
    const tree = await selectCategoryTree();
    expect(tree.map((node) => node.id)).not.toContain(first!.id);
    expect(
      (await selectSitemap()).categories.map((item) => item.slug),
    ).not.toContain(first!.slug);
    await query("UPDATE categories SET is_active = 1 WHERE id = ?", [
      first!.id,
    ]);
  });

  it("lists active products only in the sitemap and counts brands", async () => {
    const sitemap = await selectSitemap();
    expect(sitemap.products).toHaveLength(
      await scalar("SELECT COUNT(*) FROM products WHERE status = 'active'"),
    );
    const brands = await selectBrands();
    expect(brands.reduce((sum, brand) => sum + brand.productCount, 0)).toBe(
      sitemap.products.length,
    );
    expect((await selectBrands("nordkey"))[0]).toMatchObject({
      name: "Nordkey",
    });
    expect(await selectBrands("khong-co")).toEqual([]);
  });
});
