/**
 * Cache tags of the storefront (PLAN 9, Phase 4). Reads tag with these,
 * Server Actions call `updateTag` with the same helpers.
 *
 * - `catalog`: anything that lists or names products, categories, brands.
 * - `product:<id>`: every entry that shows that product (its page, lists,
 *   cards), so a stock change can refresh just those.
 * - `home`: banners and the choice of products on the home page.
 */
export const CATALOG_TAG = "catalog";
export const HOME_TAG = "home";

export const productTag = (productId: number): string => `product:${productId}`;

export const productTags = (
  products: ReadonlyArray<{ id: number }>,
): string[] => products.map(({ id }) => productTag(id));
