import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { selectCategory, selectSuggestions } from "@/lib/data/catalog-queries";
import { selectProductList, type ListScope } from "@/lib/data/product-list";
import { closeDb } from "@/lib/db/client";
import {
  EMPTY_CATALOG_QUERY,
  type CatalogQuery,
} from "@/lib/domain/catalog-query";
import { parseCatalogQuery } from "@/lib/validation/catalog";

import { runSeed } from "../../scripts/seed/index";
import { query, resetTestDatabase, scalar } from "./helpers/test-db";

// PLAN 12.2: filters, sorting and search over the seeded catalog.

const NOW = new Date("2026-12-20T03:00:00Z");

let keyboards: ListScope;

beforeAll(async () => {
  await resetTestDatabase();
  await runSeed({ now: NOW, writeImages: false });
  const category = await selectCategory("ban-phim");
  keyboards = { categoryIds: category!.scopeIds };
});

afterAll(async () => {
  await closeDb();
});

const list = (
  scope: ListScope,
  patch: Partial<CatalogQuery> = {},
  perPage?: number,
) =>
  selectProductList(scope, { ...EMPTY_CATALOG_QUERY, ...patch }, NOW, perPage);

const slugs = (result: { items: Array<{ slug: string }> }) =>
  result.items.map((item) => item.slug).sort();

/** Same question asked in plain SQL, as an independent check. */
const activeWith = (key: string, value: string) =>
  `EXISTS (SELECT 1 FROM product_attributes a WHERE a.product_id = p.id
     AND a.attr_key = '${key}' AND a.attr_value = '${value}')`;

describe("DoD: 75% + Bluetooth + 1-3 million", () => {
  it("returns exactly the matching products", async () => {
    // Read from the URL a customer would have, through the real parser.
    const filters = parseCatalogQuery({
      layout: "75%",
      connectivity: "Bluetooth",
      price_min: "1000000",
      price_max: "3000000",
    });
    const result = await selectProductList(keyboards, filters, NOW);
    expect(slugs(result)).toEqual([
      "ferrum-labs-f75-pro",
      "kitsune-works-kit-75",
      "nordkey-n75",
      "pebble-audio-hush-75",
    ]);

    const expected = await query<{ slug: string }>(
      `SELECT p.slug FROM products p
        WHERE p.status = 'active' AND p.min_price BETWEEN 1000000 AND 3000000
          AND ${activeWith("layout", "75%")}
          AND ${activeWith("connectivity", "Bluetooth")}
        ORDER BY p.slug`,
    );
    expect(slugs(result)).toEqual(expected.map((row) => row.slug));
    expect(result.total).toBe(expected.length);
  });

  it("includes both ends of the price range", async () => {
    const [n75] = await query<{ min_price: number }>(
      "SELECT min_price FROM products WHERE slug = 'nordkey-n75'",
    );
    const price = n75!.min_price;
    const exact = await list(keyboards, { priceMin: price, priceMax: price });
    expect(slugs(exact)).toContain("nordkey-n75");
    const above = await list(keyboards, { priceMin: price + 1 });
    expect(slugs(above)).not.toContain("nordkey-n75");
  });
});

describe("DoD: search 'ban phim'", () => {
  it("finds products named 'Bàn phím …' without accents", async () => {
    const result = await list({}, { q: "ban phim" });
    expect(result.match).toBe("all");
    expect(result.total).toBeGreaterThanOrEqual(24);
    expect(result.items.some((item) => item.name.startsWith("Bàn phím"))).toBe(
      true,
    );
    // Accents and case make no difference.
    const accented = await list({}, { q: "BÀN  phím" });
    expect(accented.total).toBe(result.total);
    expect(slugs(accented)).toEqual(slugs(result));
  });

  it("suggests at most 6 products and 3 categories", async () => {
    const { products, categories } = await selectSuggestions("ban phim", NOW);
    expect(products).toHaveLength(6);
    expect(products[0]).toMatchObject({
      slug: expect.any(String),
      price: { price: expect.any(Number), from: expect.any(Boolean) },
      image: { url: expect.stringContaining("/seed/") },
    });
    expect(categories.length).toBeGreaterThan(0);
    expect(categories.length).toBeLessThanOrEqual(3);
    expect(categories[0]).toEqual({ name: "Bàn phím", slug: "ban-phim" });
  });
});

describe("search", () => {
  it("wants every word when that finds something", async () => {
    const result = await list({}, { q: "nordkey 75" });
    expect(result.match).toBe("all");
    expect(result.items.length).toBeGreaterThan(0);
    expect(result.items.every((item) => item.brandName === "Nordkey")).toBe(
      true,
    );
    // "75" is too short for the full-text index but still has to match.
    expect(slugs(result)).toContain("nordkey-n75");
    expect(result.total).toBeLessThan((await list({}, { q: "nordkey" })).total);
  });

  it("falls back to some of the words, then to a substring", async () => {
    const some = await list({}, { q: "nordkey xyzxyz" });
    expect(some.match).toBe("some");
    expect(some.items.every((item) => item.brandName === "Nordkey")).toBe(true);

    // "ordke" starts no word: only LIKE '%…%' can find it.
    const substring = await list({}, { q: "ordke" });
    expect(substring.match).toBe("substring");
    expect(substring.total).toBeGreaterThan(0);
  });

  it("matches prefixes while typing", async () => {
    expect((await list({}, { q: "gate" })).total).toBeGreaterThan(0);
  });

  it.each(["xyzxyz", "%", "_", '+-*"()~<>@', "'; DROP TABLE products; --"])(
    "handles %j without failing",
    async (q) => {
      const result = await list({}, { q });
      expect(result.page).toBe(1);
      if (q === "xyzxyz") {
        expect(result).toMatchObject({ total: 0, items: [], match: null });
      }
      expect(await scalar("SELECT COUNT(*) FROM products")).toBeGreaterThan(40);
    },
  );

  it("never shows drafts", async () => {
    const draft = "ferrum-labs-f60-prototype";
    expect(
      await scalar(
        "SELECT COUNT(*) FROM products WHERE slug = ? AND status = 'draft'",
        [draft],
      ),
    ).toBe(1);
    const found = await list({}, { q: "ferrum labs f60" }, 100);
    expect(slugs(found)).not.toContain(draft);
    expect(slugs(await list({}, {}, 100))).not.toContain(draft);
    const { products } = await selectSuggestions("f60 prototype", NOW);
    expect(products.map((item) => item.slug)).not.toContain(draft);
  });
});

describe("filters", () => {
  it("combines values of one group with OR and groups with AND", async () => {
    const layout75 = await list(keyboards, { attributes: { layout: ["75%"] } });
    const layout65 = await list(keyboards, { attributes: { layout: ["65%"] } });
    const both = await list(keyboards, {
      attributes: { layout: ["65%", "75%"] },
    });
    expect(both.total).toBe(layout65.total + layout75.total);

    const wired = await list(keyboards, {
      attributes: { layout: ["75%"], hotswap: ["Không"] },
    });
    expect(wired.total).toBeLessThan(layout75.total);
  });

  it("filters by brand slug; an unknown brand matches nothing", async () => {
    const nordkey = await list(keyboards, { brands: ["nordkey"] });
    expect(nordkey.items.every((item) => item.brandName === "Nordkey")).toBe(
      true,
    );
    expect((await list(keyboards, { brands: ["khong-co"] })).total).toBe(0);
  });

  it("in stock means at least one active variant with stock", async () => {
    const all = await list(keyboards, {}, 100);
    const inStock = await list(keyboards, { inStock: true }, 100);
    expect(slugs(all)).toContain("mono-supply-m60-lite");
    expect(slugs(inStock)).not.toContain("mono-supply-m60-lite");
    expect(inStock.items.every((item) => item.inStock)).toBe(true);
    expect(all.facets.inStockCount).toBe(inStock.total);
  });

  it("a parent category lists its children's products", async () => {
    const child = await selectCategory("ban-phim-75");
    expect(child?.parent).toEqual({ name: "Bàn phím", slug: "ban-phim" });
    const own = await list({ categoryIds: child!.scopeIds }, {}, 100);
    const parent = await list(keyboards, {}, 100);
    expect(own.total).toBeGreaterThan(0);
    expect(slugs(parent)).toEqual(expect.arrayContaining(slugs(own)));
    expect(await selectCategory("khong-co")).toBeNull();
  });
});

describe("facet numbers", () => {
  it("each number is what ticking that box would show", async () => {
    const base = { attributes: { connectivity: ["Bluetooth"] } };
    const { facets } = await list(keyboards, base);
    const layout = facets.attributes.find((facet) => facet.key === "layout")!;
    expect(layout.values.map((item) => item.value)).toEqual([
      "60%",
      "65%",
      "75%",
      "TKL",
      "Full",
    ]);
    for (const item of layout.values) {
      const result = await list(keyboards, {
        attributes: { ...base.attributes, layout: [item.value] },
      });
      expect(result.total, item.value).toBe(item.count);
    }
    for (const brand of facets.brands) {
      const result = await list(keyboards, { ...base, brands: [brand.value] });
      expect(result.total, brand.value).toBe(brand.count);
    }
  });

  it("does not count a group against itself", async () => {
    const without = await list(keyboards);
    const withLayout = await list(keyboards, {
      attributes: { layout: ["75%"] },
    });
    const layoutOf = (result: typeof without) =>
      result.facets.attributes.find((facet) => facet.key === "layout");
    expect(layoutOf(withLayout)).toEqual(layoutOf(without));
    expect(withLayout.facets.brands.map((brand) => brand.value)).toEqual(
      without.facets.brands.map((brand) => brand.value),
    );
  });

  it("keeps a selected value visible even when nothing has it", async () => {
    const result = await list(keyboards, { attributes: { layout: ["40%"] } });
    expect(result.total).toBe(0);
    expect(
      result.facets.attributes
        .find((facet) => facet.key === "layout")
        ?.values.find((item) => item.value === "40%"),
    ).toEqual({ value: "40%", label: "40%", count: 0 });
  });

  it("gives the price range before the price filter", async () => {
    const all = await list(keyboards);
    const narrow = await list(keyboards, { priceMax: 1_000_000 });
    expect(narrow.facets.priceBounds).toEqual(all.facets.priceBounds);
    expect(all.facets.priceBounds!.min).toBeLessThan(1_000_000);
  });
});

describe("sorting and pages", () => {
  const prices = (result: Awaited<ReturnType<typeof list>>) =>
    result.items.map((item) => item.price.price);

  it("sorts by the price the card shows", async () => {
    const up = prices(await list({}, { sort: "price_asc" }, 100));
    expect(up).toEqual([...up].sort((a, b) => a - b));
    const down = prices(await list({}, { sort: "price_desc" }, 100));
    expect(down).toEqual([...down].sort((a, b) => b - a));
  });

  it.each([
    ["best_selling", "sold_count DESC"],
    ["rating", "rating_avg DESC"],
    ["newest", "published_at DESC"],
  ] as const)("sorts by %s", async (sort, order) => {
    const result = await list({}, { sort }, 5);
    const column = order.split(" ")[0]!;
    const rows = await query<{ value: string | Date }>(
      `SELECT ${column} AS value FROM products WHERE status = 'active' ORDER BY ${order} LIMIT 5`,
    );
    const actual = await Promise.all(
      result.items.map(
        async (item) =>
          (
            await query<{ value: string | Date }>(
              `SELECT ${column} AS value FROM products WHERE id = ?`,
              [item.id],
            )
          )[0]!.value,
      ),
    );
    expect(actual).toEqual(rows.map((row) => row.value));
  });

  it("pages through everything exactly once, for every sort", async () => {
    const total = (await list({})).total;
    for (const sort of ["newest", "rating", "price_asc"] as const) {
      const seen: number[] = [];
      const pages = Math.ceil(total / 7);
      for (let page = 1; page <= pages; page += 1) {
        const result = await list({}, { sort, page }, 7);
        expect(result.totalPages).toBe(pages);
        seen.push(...result.items.map((item) => item.id));
      }
      expect(new Set(seen).size, sort).toBe(total);
      expect(seen).toHaveLength(total);
    }
  });

  it("shows 24 per page and the last page for a page too far", async () => {
    const first = await list({});
    expect(first.items).toHaveLength(24);
    const far = await list({}, { page: 999 });
    expect(far.page).toBe(far.totalPages);
    expect(far.items.length).toBeGreaterThan(0);
  });
});
