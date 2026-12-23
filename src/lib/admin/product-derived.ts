import "server-only";

import { and, asc, eq, inArray, or } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";

import {
  brands,
  categories,
  productAttributes,
  products,
  variants,
} from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tx";
import { priceRange } from "@/lib/domain/product-rules";
import { buildSearchText } from "@/lib/domain/text";

/**
 * Columns of `products` that are computed from other tables: the search text
 * (PLAN 6.12) and the price range. Call it in the transaction that changed a
 * name, an attribute, an option or a price, READ COMMITTED (`ORDER_TX`).
 */
export async function refreshDerived(
  tx: Tx,
  productIds: ReadonlyArray<number>,
  now: Date,
): Promise<void> {
  if (productIds.length === 0) return;
  const ids = [...productIds];
  // Lowest id first. A price that is being saved right now is read once it is
  // there; without the lock its range would be overwritten with the old one.
  await tx
    .select({ id: products.id })
    .from(products)
    .where(inArray(products.id, ids))
    .orderBy(asc(products.id))
    .for("update");
  const parent = alias(categories, "parent");
  const rows = await tx
    .select({
      id: products.id,
      name: products.name,
      brand: brands.name,
      category: categories.name,
      parent: parent.name,
      searchText: products.searchText,
      minPrice: products.minPrice,
      maxPrice: products.maxPrice,
    })
    .from(products)
    .innerJoin(brands, eq(brands.id, products.brandId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(parent, eq(parent.id, categories.parentId))
    .where(inArray(products.id, ids))
    .orderBy(asc(products.id));
  const attributes = await tx
    .select()
    .from(productAttributes)
    .where(inArray(productAttributes.productId, ids))
    .orderBy(asc(productAttributes.id));
  const versions = await tx
    .select()
    .from(variants)
    .where(inArray(variants.productId, ids))
    .orderBy(asc(variants.sort), asc(variants.id));

  for (const row of rows) {
    const own = versions.filter((variant) => variant.productId === row.id);
    const next = {
      searchText: buildSearchText([
        row.name,
        row.brand,
        row.category,
        row.parent,
        ...attributes
          .filter((attribute) => attribute.productId === row.id)
          .map((attribute) => attribute.attrValue),
        ...own.flatMap((variant) => Object.values(variant.options)),
      ]),
      ...priceRange(own),
    };
    if (
      next.searchText !== row.searchText ||
      next.minPrice !== row.minPrice ||
      next.maxPrice !== row.maxPrice
    ) {
      await tx
        .update(products)
        .set({ ...next, updatedAt: now })
        .where(eq(products.id, row.id));
    }
  }
}

/** Products whose search text contains the name of this brand or category. */
export async function productsNamedAfter(
  tx: Tx,
  what: { brandId: number } | { categoryId: number },
): Promise<number[]> {
  const rows = await tx
    .select({ id: products.id })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(
      and(
        "brandId" in what
          ? eq(products.brandId, what.brandId)
          : or(
              eq(categories.id, what.categoryId),
              eq(categories.parentId, what.categoryId),
            ),
      ),
    );
  return rows.map((row) => row.id);
}
