import "server-only";

import {
  and,
  count,
  desc,
  eq,
  inArray,
  max,
  min,
  notInArray,
  sql,
  type SQL,
} from "drizzle-orm";

import { db } from "@/lib/db/client";
import { brands, productAttributes, products } from "@/lib/db/schema";
import {
  compareAttributeValues,
  effectiveSort,
  PRODUCTS_PER_PAGE,
  type CatalogQuery,
  type ProductSort,
} from "@/lib/domain/catalog-query";
import {
  PRODUCT_ATTRIBUTE_KEYS,
  type ProductAttributeKey,
} from "@/lib/domain/enums";
import { clampPage } from "@/lib/ui/pagination";

import {
  filterConditions,
  hasStock,
  isListed,
  SEARCH_STEPS,
  type FacetName,
  type SearchClause,
} from "./catalog-search";
import type {
  Facets,
  FacetValue,
  ProductListDTO,
  SearchMatch,
} from "./catalog-types";
import { selectCards } from "./product-cards";

/** What a listing page is about, before any filter. */
export type ListScope = {
  /** A category and its children. */
  categoryIds?: number[];
  brandId?: number;
};

async function countProducts(where: SQL | undefined): Promise<number> {
  const [row] = await db.select({ total: count() }).from(products).where(where);
  return row?.total ?? 0;
}

function scopeConditions(scope: ListScope): SQL[] {
  const conditions = [isListed()];
  if (scope.categoryIds) {
    conditions.push(
      scope.categoryIds.length > 0
        ? inArray(products.categoryId, scope.categoryIds)
        : sql`FALSE`,
    );
  }
  if (scope.brandId !== undefined) {
    conditions.push(eq(products.brandId, scope.brandId));
  }
  return conditions;
}

/**
 * First way of matching the search words that finds something in the scope.
 * Filters are not part of the test, so ticking a box never changes how the
 * words are read.
 */
async function resolveSearch(
  q: string,
  scope: SQL[],
): Promise<{ match: SearchMatch; clause: SearchClause | null }> {
  if (q === "") return { match: null, clause: null };
  for (const { match, build } of SEARCH_STEPS) {
    const clause = build(q);
    if (clause && (await countProducts(and(...scope, clause.where))) > 0) {
      return { match, clause };
    }
  }
  return { match: null, clause: { where: sql`FALSE`, score: null } };
}

function orderBy(sort: ProductSort, score: SQL | null): SQL[] {
  // The id settles ties, so pages never repeat or skip a product.
  const last = desc(products.id);
  switch (sort) {
    case "relevance":
      return [...(score ? [desc(score)] : []), desc(products.soldCount), last];
    case "best_selling":
      return [desc(products.soldCount), desc(products.ratingCount), last];
    case "price_asc":
      return [sql`${products.minPrice} ASC`, last];
    case "price_desc":
      return [desc(products.minPrice), last];
    case "rating":
      return [desc(products.ratingAvg), desc(products.ratingCount), last];
    case "newest":
      return [desc(products.publishedAt), last];
  }
}

async function resolveBrandIds(slugs: string[]): Promise<number[]> {
  if (slugs.length === 0) return [];
  const rows = await db
    .select({ id: brands.id })
    .from(brands)
    .where(inArray(brands.slug, slugs));
  return rows.map((row) => row.id);
}

type AttributeCount = { key: string; value: string; count: number };

async function countAttributes(
  where: SQL[],
  keys: SQL | undefined,
): Promise<AttributeCount[]> {
  return db
    .select({
      key: productAttributes.attrKey,
      value: productAttributes.attrValue,
      count: count(),
    })
    .from(productAttributes)
    .innerJoin(products, eq(products.id, productAttributes.productId))
    .where(and(...where, keys))
    .groupBy(productAttributes.attrKey, productAttributes.attrValue);
}

async function countBrands(where: SQL[]) {
  return db
    .select({ value: brands.slug, label: brands.name, count: count() })
    .from(products)
    .innerJoin(brands, eq(brands.id, products.brandId))
    .where(and(...where))
    .groupBy(brands.slug, brands.name);
}

/**
 * Options of the filter panel. The list of options comes from the scope alone
 * (it never jumps around while filtering); each number says how many products
 * that option would show together with the other groups' filters.
 */
async function selectFacets(
  base: SQL[],
  query: CatalogQuery,
  brandIds: number[],
): Promise<Facets> {
  const filtered = (except?: FacetName) => [
    ...base,
    ...filterConditions(query, brandIds, except),
  ];
  const activeKeys = PRODUCT_ATTRIBUTE_KEYS.filter(
    (key) => (query.attributes[key]?.length ?? 0) > 0,
  );

  const [
    allBrands,
    allValues,
    brandCounts,
    restCounts,
    activeCounts,
    inStockCount,
    bounds,
  ] = await Promise.all([
    countBrands(base),
    countAttributes(base, undefined),
    countBrands(filtered("brand")),
    countAttributes(
      filtered(),
      activeKeys.length > 0
        ? notInArray(productAttributes.attrKey, activeKeys)
        : undefined,
    ),
    Promise.all(
      activeKeys.map((key) =>
        countAttributes(filtered(key), eq(productAttributes.attrKey, key)),
      ),
    ),
    countProducts(and(...filtered("in_stock"), hasStock())),
    db
      .select({ min: min(products.minPrice), max: max(products.minPrice) })
      .from(products)
      .where(and(...filtered("price"))),
  ]);

  const brandCount = new Map(brandCounts.map((row) => [row.value, row.count]));
  const valueCount = new Map(
    [...restCounts, ...activeCounts.flat()].map((row) => [
      `${row.key}\u0000${row.value}`,
      row.count,
    ]),
  );

  const valuesOf = (key: ProductAttributeKey): FacetValue[] => {
    const known = allValues
      .filter((row) => row.key === key)
      .map((row) => row.value);
    // A value only the URL knows stays visible, so it can be unticked.
    const all = new Set([...known, ...(query.attributes[key] ?? [])]);
    return [...all]
      .sort((a, b) => compareAttributeValues(key, a, b))
      .map((value) => ({
        value,
        label: value,
        count: valueCount.get(`${key}\u0000${value}`) ?? 0,
      }));
  };

  const priceRow = bounds[0];
  return {
    brands: allBrands
      .map((row) => ({ ...row, count: brandCount.get(row.value) ?? 0 }))
      .sort((a, b) => a.label.localeCompare(b.label, "vi")),
    attributes: PRODUCT_ATTRIBUTE_KEYS.map((key) => ({
      key,
      values: valuesOf(key),
    })).filter(
      ({ key, values }) =>
        values.length > 1 || (query.attributes[key]?.length ?? 0) > 0,
    ),
    inStockCount,
    priceBounds:
      priceRow && priceRow.min !== null && priceRow.max !== null
        ? { min: priceRow.min, max: priceRow.max }
        : null,
  };
}

/**
 * One page of products with the filter panel's numbers (PLAN 6.12, 8.1).
 * Prices are filtered and sorted by `products.min_price`, the everyday price
 * of the cheapest variant; a running flash sale does not move products.
 */
export async function selectProductList(
  scope: ListScope,
  query: CatalogQuery,
  now: Date,
  perPage = PRODUCTS_PER_PAGE,
): Promise<ProductListDTO> {
  const scopeWhere = scopeConditions(scope);
  const [{ match, clause }, brandIds] = await Promise.all([
    resolveSearch(query.q, scopeWhere),
    resolveBrandIds(query.brands),
  ]);
  const base = clause ? [...scopeWhere, clause.where] : scopeWhere;
  const where = and(...base, ...filterConditions(query, brandIds));

  const [total, facets] = await Promise.all([
    countProducts(where),
    selectFacets(base, query, brandIds),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const page = clampPage(query.page, totalPages);

  const rows =
    total === 0
      ? []
      : await db
          .select({ id: products.id })
          .from(products)
          .where(where)
          .orderBy(...orderBy(effectiveSort(query), clause?.score ?? null))
          .limit(perPage)
          .offset((page - 1) * perPage);

  return {
    items: await selectCards(
      rows.map((row) => row.id),
      now,
    ),
    asOf: now.getTime(),
    total,
    page,
    totalPages,
    facets,
    match,
  };
}
