/**
 * Filter + sort + page state of a product list, as it appears on the URL
 * (PLAN 8.1): `?brand=nordkey&layout=75%25&price_min=1000000&sort=price_asc&page=2`.
 * Pure: parsing lives in `src/lib/validation/catalog.ts`.
 */
import {
  PRODUCT_ATTRIBUTE_KEYS,
  PRODUCT_ATTRIBUTE_LABELS,
  type ProductAttributeKey,
} from "./enums";
import { formatVnd } from "./money";

export const PRODUCTS_PER_PAGE = 24;

export const PRODUCT_SORTS = [
  "relevance",
  "newest",
  "best_selling",
  "price_asc",
  "price_desc",
  "rating",
] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export const PRODUCT_SORT_LABELS: Record<ProductSort, string> = {
  relevance: "Khớp nhất",
  newest: "Mới nhất",
  best_selling: "Bán chạy",
  price_asc: "Giá tăng dần",
  price_desc: "Giá giảm dần",
  rating: "Đánh giá cao",
};

export type AttributeFilters = Partial<Record<ProductAttributeKey, string[]>>;

export type CatalogQuery = {
  /** Search words; "" outside of /search. */
  q: string;
  /** Brand slugs, OR. */
  brands: string[];
  /** OR inside one attribute, AND between attributes. */
  attributes: AttributeFilters;
  priceMin: number | null;
  priceMax: number | null;
  inStock: boolean;
  /** null = the default of the page (relevance when searching, else newest). */
  sort: ProductSort | null;
  page: number;
};

export const EMPTY_CATALOG_QUERY: CatalogQuery = {
  q: "",
  brands: [],
  attributes: {},
  priceMin: null,
  priceMax: null,
  inStock: false,
  sort: null,
  page: 1,
};

/** Sort actually applied: "relevance" only means something with a search. */
export function effectiveSort(
  query: Pick<CatalogQuery, "q" | "sort">,
): ProductSort {
  const fallback: ProductSort = query.q === "" ? "newest" : "relevance";
  if (query.sort === null) return fallback;
  if (query.sort === "relevance" && query.q === "") return fallback;
  return query.sort;
}

export function sortOptions(hasSearch: boolean): ProductSort[] {
  return PRODUCT_SORTS.filter((sort) => hasSearch || sort !== "relevance");
}

/** URL parameters of a query, in a fixed order; defaults are left out. */
export function toSearchParams(query: CatalogQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  for (const brand of query.brands) params.append("brand", brand);
  for (const key of PRODUCT_ATTRIBUTE_KEYS) {
    for (const value of query.attributes[key] ?? []) params.append(key, value);
  }
  if (query.priceMin !== null) params.set("price_min", String(query.priceMin));
  if (query.priceMax !== null) params.set("price_max", String(query.priceMax));
  if (query.inStock) params.set("in_stock", "1");
  if (query.sort !== null) params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

export function catalogHref(pathname: string, query: CatalogQuery): string {
  const qs = toSearchParams(query).toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/** Any filter or sort change goes back to page 1. */
export function withFilters(
  query: CatalogQuery,
  patch: Partial<Omit<CatalogQuery, "page">>,
): CatalogQuery {
  return { ...query, ...patch, page: 1 };
}

const toggled = (list: ReadonlyArray<string>, value: string): string[] =>
  list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value].sort();

export function toggleBrand(query: CatalogQuery, slug: string): CatalogQuery {
  return withFilters(query, { brands: toggled(query.brands, slug) });
}

export function toggleAttribute(
  query: CatalogQuery,
  key: ProductAttributeKey,
  value: string,
): CatalogQuery {
  const values = toggled(query.attributes[key] ?? [], value);
  const attributes: AttributeFilters = { ...query.attributes, [key]: values };
  if (values.length === 0) delete attributes[key];
  return withFilters(query, { attributes });
}

/** Drops every filter but keeps the search words and the sort. */
export function clearFilters(query: CatalogQuery): CatalogQuery {
  return { ...EMPTY_CATALOG_QUERY, q: query.q, sort: query.sort };
}

/** "1.000.000₫ – 3.000.000₫", "Từ 1.000.000₫", "Đến 500.000₫". */
export function priceRangeLabel(
  min: number | null,
  max: number | null,
): string | null {
  if (min !== null && max !== null) {
    return `${formatVnd(min)} – ${formatVnd(max)}`;
  }
  if (min !== null) return `Từ ${formatVnd(min)}`;
  if (max !== null) return `Đến ${formatVnd(max)}`;
  return null;
}

export type ActiveFilter = {
  key: string;
  label: string;
  /** The query without this filter. */
  without: CatalogQuery;
};

/** Removable chips above the product grid. */
export function activeFilters(
  query: CatalogQuery,
  brandNames: Readonly<Record<string, string>> = {},
): ActiveFilter[] {
  const chips: ActiveFilter[] = query.brands.map((slug) => ({
    key: `brand:${slug}`,
    label: brandNames[slug] ?? slug,
    without: toggleBrand(query, slug),
  }));
  for (const key of PRODUCT_ATTRIBUTE_KEYS) {
    for (const value of query.attributes[key] ?? []) {
      chips.push({
        key: `${key}:${value}`,
        label: `${PRODUCT_ATTRIBUTE_LABELS[key]}: ${value}`,
        without: toggleAttribute(query, key, value),
      });
    }
  }
  const price = priceRangeLabel(query.priceMin, query.priceMax);
  if (price) {
    chips.push({
      key: "price",
      label: price,
      without: withFilters(query, { priceMin: null, priceMax: null }),
    });
  }
  if (query.inStock) {
    chips.push({
      key: "in_stock",
      label: "Còn hàng",
      without: withFilters(query, { inStock: false }),
    });
  }
  return chips;
}

/** Shown before other values, in this order; the rest sort by name. */
const VALUE_ORDER: Partial<Record<ProductAttributeKey, readonly string[]>> = {
  layout: ["60%", "65%", "75%", "TKL", "Full"],
  connectivity: ["Có dây", "Bluetooth", "2.4GHz"],
  hotswap: ["Có", "Không"],
  switch_type: ["Linear", "Tactile", "Clicky"],
  size: ["S", "M", "L", "XL"],
};

export function compareAttributeValues(
  key: ProductAttributeKey,
  a: string,
  b: string,
): number {
  const order = VALUE_ORDER[key] ?? [];
  const rank = (value: string) => {
    const index = order.indexOf(value);
    return index === -1 ? order.length : index;
  };
  return rank(a) - rank(b) || a.localeCompare(b, "vi");
}

/** Price shortcuts in the filter panel. */
export const PRICE_PRESETS: ReadonlyArray<{
  label: string;
  min: number | null;
  max: number | null;
}> = [
  { label: "Dưới 500.000₫", min: null, max: 500_000 },
  { label: "500.000₫ – 1 triệu", min: 500_000, max: 1_000_000 },
  { label: "1 – 3 triệu", min: 1_000_000, max: 3_000_000 },
  { label: "Trên 3 triệu", min: 3_000_000, max: null },
];
