import { describe, expect, it } from "vitest";

import {
  activeFilters,
  catalogHref,
  clearFilters,
  compareAttributeValues,
  effectiveSort,
  EMPTY_CATALOG_QUERY,
  priceRangeLabel,
  sortOptions,
  toggleAttribute,
  toggleBrand,
  toSearchParams,
  withFilters,
} from "@/lib/domain/catalog-query";
import {
  parseCatalogQuery,
  parseIdList,
  reviewListSchema,
  suggestQuerySchema,
} from "@/lib/validation/catalog";

describe("parseCatalogQuery", () => {
  it("reads the example URL of PLAN 8.1", () => {
    const params = Object.fromEntries(
      new URLSearchParams("brand=akko&layout=75%25&sort=price_asc&page=2"),
    );
    expect(parseCatalogQuery(params)).toEqual({
      ...EMPTY_CATALOG_QUERY,
      brands: ["akko"],
      attributes: { layout: ["75%"] },
      sort: "price_asc",
      page: 2,
    });
  });

  it("collects repeated parameters, unique and sorted", () => {
    const query = parseCatalogQuery({
      connectivity: ["Bluetooth", "2.4GHz", "Bluetooth"],
      brand: ["nordkey", "ferrum-labs"],
    });
    expect(query.attributes.connectivity).toEqual(["2.4GHz", "Bluetooth"]);
    expect(query.brands).toEqual(["ferrum-labs", "nordkey"]);
  });

  it("accepts prices as people type them and swaps a reversed range", () => {
    expect(
      parseCatalogQuery({ price_min: "3.000.000", price_max: "1 000 000₫" }),
    ).toMatchObject({ priceMin: 1_000_000, priceMax: 3_000_000 });
  });

  it("drops junk instead of failing", () => {
    expect(
      parseCatalogQuery({
        brand: ["Robert'); DROP TABLE", "../x"],
        layout: "",
        price_min: "-5",
        price_max: "1e9",
        in_stock: "yes",
        sort: "random",
        page: "-3",
        unknown: "1",
      }),
    ).toEqual(EMPTY_CATALOG_QUERY);
  });

  it("caps the search text and the number of values", () => {
    expect(parseCatalogQuery({ q: "a".repeat(500) }).q).toHaveLength(60);
    expect(parseCatalogQuery({ q: "  bàn   phím " }).q).toBe("bàn phím");
    const many = Array.from({ length: 50 }, (_, i) => `v${i}`);
    expect(parseCatalogQuery({ size: many }).attributes.size).toHaveLength(12);
  });
});

describe("URL round trip", () => {
  it("writes the same query back, defaults left out", () => {
    const query = {
      ...EMPTY_CATALOG_QUERY,
      q: "phím cơ",
      brands: ["nordkey"],
      attributes: { layout: ["75%"], connectivity: ["Bluetooth"] },
      priceMin: 1_000_000,
      priceMax: 3_000_000,
      inStock: true,
      sort: "rating" as const,
      page: 3,
    };
    const params = toSearchParams(query);
    expect(parseCatalogQuery(Object.fromEntries(params))).toEqual(query);
    expect(catalogHref("/c/ban-phim", EMPTY_CATALOG_QUERY)).toBe("/c/ban-phim");
    expect(
      catalogHref("/c/ban-phim", {
        ...EMPTY_CATALOG_QUERY,
        attributes: { layout: ["75%"] },
      }),
    ).toBe("/c/ban-phim?layout=75%25");
  });
});

describe("changing filters", () => {
  const onPage3 = { ...EMPTY_CATALOG_QUERY, q: "phim", page: 3 };

  it("goes back to page 1 and toggles values on and off", () => {
    const added = toggleBrand(onPage3, "nordkey");
    expect(added).toMatchObject({ brands: ["nordkey"], page: 1 });
    expect(toggleBrand(added, "nordkey").brands).toEqual([]);

    const layout = toggleAttribute(onPage3, "layout", "75%");
    expect(layout.attributes).toEqual({ layout: ["75%"] });
    expect(toggleAttribute(layout, "layout", "75%").attributes).toEqual({});
    expect(withFilters(onPage3, { inStock: true }).page).toBe(1);
  });

  it("clears filters but keeps the search and the sort", () => {
    expect(
      clearFilters({
        ...onPage3,
        brands: ["x"],
        inStock: true,
        sort: "rating",
      }),
    ).toEqual({ ...EMPTY_CATALOG_QUERY, q: "phim", sort: "rating" });
  });

  it("builds a removable chip per filter", () => {
    const query = {
      ...EMPTY_CATALOG_QUERY,
      brands: ["nordkey"],
      attributes: { layout: ["65%", "75%"] },
      priceMin: 1_000_000,
      inStock: true,
    };
    const chips = activeFilters(query, { nordkey: "Nordkey" });
    expect(chips.map((chip) => chip.label)).toEqual([
      "Nordkey",
      "Layout: 65%",
      "Layout: 75%",
      "Từ 1.000.000₫",
      "Còn hàng",
    ]);
    expect(chips[1]?.without.attributes.layout).toEqual(["75%"]);
    expect(chips[3]?.without.priceMin).toBeNull();
  });
});

describe("sorting", () => {
  it("defaults to relevance when searching, newest otherwise", () => {
    expect(effectiveSort({ q: "phim", sort: null })).toBe("relevance");
    expect(effectiveSort({ q: "", sort: null })).toBe("newest");
    expect(effectiveSort({ q: "", sort: "relevance" })).toBe("newest");
    expect(effectiveSort({ q: "phim", sort: "price_asc" })).toBe("price_asc");
  });

  it("offers relevance only with a search", () => {
    expect(sortOptions(false)).not.toContain("relevance");
    expect(sortOptions(true)[0]).toBe("relevance");
  });
});

describe("labels", () => {
  it("orders layouts and sizes the way people expect", () => {
    const layouts = ["Full", "TKL", "75%", "60%"];
    expect(
      layouts.sort((a, b) => compareAttributeValues("layout", a, b)),
    ).toEqual(["60%", "75%", "TKL", "Full"]);
    expect(
      ["XL", "S", "L", "M"].sort((a, b) =>
        compareAttributeValues("size", a, b),
      ),
    ).toEqual(["S", "M", "L", "XL"]);
  });

  it("describes a price range", () => {
    expect(priceRangeLabel(null, null)).toBeNull();
    expect(priceRangeLabel(null, 500_000)).toBe("Đến 500.000₫");
    expect(priceRangeLabel(1_000_000, 3_000_000)).toBe(
      "1.000.000₫ – 3.000.000₫",
    );
  });
});

describe("other catalog inputs", () => {
  it("needs two characters for suggestions", () => {
    expect(suggestQuerySchema.safeParse({ q: " b " }).success).toBe(false);
    expect(suggestQuerySchema.parse({ q: " ba " }).q).toBe("ba");
    expect(suggestQuerySchema.safeParse({ q: null }).success).toBe(false);
  });

  it("parses id lists", () => {
    expect(parseIdList("3,1,3,x,-2,1.5,7", 3)).toEqual([3, 1, 7]);
    expect(parseIdList(["1", "2,4"], 10)).toEqual([1, 2, 4]);
    expect(parseIdList(undefined, 3)).toEqual([]);
  });

  it("falls back to all stars and page 1 for reviews", () => {
    expect(
      reviewListSchema.parse({ productId: "4", stars: "9", page: "zero" }),
    ).toEqual({ productId: 4, stars: null, page: 1 });
    expect(
      reviewListSchema.safeParse({ productId: "abc", stars: null, page: 1 })
        .success,
    ).toBe(false);
  });
});
