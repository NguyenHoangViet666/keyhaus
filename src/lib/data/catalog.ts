import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { CatalogQuery } from "@/lib/domain/catalog-query";

import { CATALOG_TAG, HOME_TAG, productTag, productTags } from "./cache-tags";
import {
  selectBrands,
  selectCategory,
  selectCategorySlugs,
  selectCategoryTree,
  selectCompare,
  selectFlashSales,
  selectHome,
  selectProduct,
  selectProductSlugs,
  selectQuestions,
  selectRelated,
  selectReviews,
  selectSitemap,
  selectSuggestions,
} from "./catalog-queries";
import type { CardList } from "./catalog-types";
import { selectCards } from "./product-cards";
import { selectProductList, type ListScope } from "./product-list";

/**
 * Cached storefront reads (PLAN 2.2, Phase 4). Each entry lives by the
 * `catalog` profile of next.config.ts and carries the tags of what it shows:
 * admin actions call `updateTag('catalog' | 'home' | 'product:<id>')`.
 *
 * The clock is read inside the cache on purpose: results carry `asOf`, and
 * client components correct flash-sale prices from the visitor's own clock.
 */

export async function getCategoryTree() {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  return selectCategoryTree();
}

export async function getCategory(slug: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  return selectCategory(slug);
}

export async function getCategorySlugs() {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  return selectCategorySlugs();
}

export async function getBrands() {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  return selectBrands();
}

export async function getBrand(slug: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  return (await selectBrands(slug))[0] ?? null;
}

export async function getProductList(scope: ListScope, query: CatalogQuery) {
  "use cache";
  cacheLife("catalog");
  const list = await selectProductList(scope, query, new Date());
  cacheTag(CATALOG_TAG, ...productTags(list.items));
  return list;
}

export async function getProductSlugs() {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  return selectProductSlugs();
}

export async function getProduct(slug: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  const product = await selectProduct(slug, new Date());
  if (product) cacheTag(productTag(product.id));
  return product;
}

export async function getRelatedProducts(
  id: number,
  categoryId: number,
): Promise<CardList> {
  "use cache";
  cacheLife("catalog");
  const now = new Date();
  const items = await selectRelated({ id, categoryId }, now);
  cacheTag(CATALOG_TAG, ...productTags(items));
  return { items, asOf: now.getTime() };
}

export async function getReviews(
  productId: number,
  stars: number | null,
  page: number,
) {
  "use cache";
  cacheLife("catalog");
  cacheTag(productTag(productId));
  return selectReviews(productId, { stars, page });
}

export async function getQuestions(productId: number) {
  "use cache";
  cacheLife("catalog");
  cacheTag(productTag(productId));
  return selectQuestions(productId);
}

/** Cards by id: recently viewed products. */
export async function getCards(ids: number[]): Promise<CardList> {
  "use cache";
  cacheLife("catalog");
  const now = new Date();
  const items = await selectCards(ids, now);
  cacheTag(CATALOG_TAG, ...productTags(items));
  return { items, asOf: now.getTime() };
}

export async function getCompare(ids: number[]) {
  "use cache";
  cacheLife("catalog");
  const compare = await selectCompare(ids, new Date());
  cacheTag(CATALOG_TAG, ...productTags(compare.products));
  return compare;
}

export async function getFlashSales() {
  "use cache";
  cacheLife("catalog");
  const result = await selectFlashSales(new Date());
  const shown = result.sales
    .flatMap((sale) => sale.items)
    .map((item) => productTag(item.productId));
  // A cache entry takes at most 128 tags.
  cacheTag(CATALOG_TAG, ...[...new Set(shown)].slice(0, 100));
  return result;
}

export async function getHome() {
  "use cache";
  cacheLife("catalog");
  const home = await selectHome(new Date());
  cacheTag(
    HOME_TAG,
    CATALOG_TAG,
    ...productTags([...home.bestSellers, ...home.newArrivals]),
  );
  return home;
}

export async function getSuggestions(q: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  return selectSuggestions(q, new Date());
}

export async function getSitemapEntries() {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  return selectSitemap();
}
