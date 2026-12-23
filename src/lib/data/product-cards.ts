import "server-only";

import { and, asc, eq, gt, inArray } from "drizzle-orm";

import { db } from "@/lib/db/client";
import {
  brands,
  flashSaleItems,
  flashSales,
  productImages,
  products,
  variants,
} from "@/lib/db/schema";
import type { DbOrTx } from "@/lib/db/tx";
import {
  cardPrices,
  flashUnitsLeft,
  type FlashOffer,
} from "@/lib/domain/pricing";

import type { ImageDTO, ProductCardDTO } from "./catalog-types";
import { isListed } from "./catalog-search";

/** Building blocks shared by every query that shows products. */

export function groupBy<T, K>(
  rows: ReadonlyArray<T>,
  keyOf: (row: T) => K,
): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

/**
 * The flash sale that matters for each variant: the running one, or else the
 * next one, skipping sales that are over or sold out.
 */
export async function selectFlashOffers(
  variantIds: ReadonlyArray<number>,
  now: Date,
  executor: DbOrTx = db,
): Promise<Map<number, FlashOffer>> {
  const offers = new Map<number, FlashOffer>();
  if (variantIds.length === 0) return offers;
  const rows = await executor
    .select({
      variantId: flashSaleItems.variantId,
      flashSaleItemId: flashSaleItems.id,
      salePrice: flashSaleItems.salePrice,
      quota: flashSaleItems.quota,
      sold: flashSaleItems.sold,
      startsAt: flashSales.startsAt,
      endsAt: flashSales.endsAt,
    })
    .from(flashSaleItems)
    .innerJoin(flashSales, eq(flashSales.id, flashSaleItems.flashSaleId))
    .where(
      and(
        inArray(flashSaleItems.variantId, [...variantIds]),
        eq(flashSales.isActive, true),
        gt(flashSales.endsAt, now),
      ),
    )
    .orderBy(asc(flashSales.startsAt), asc(flashSaleItems.id));
  for (const { variantId, startsAt, endsAt, ...offer } of rows) {
    if (offers.has(variantId) || flashUnitsLeft(offer) === 0) continue;
    offers.set(variantId, {
      ...offer,
      startsAt: startsAt.getTime(),
      endsAt: endsAt.getTime(),
    });
  }
  return offers;
}

const imageColumns = {
  id: productImages.id,
  productId: productImages.productId,
  url: productImages.url,
  alt: productImages.alt,
  width: productImages.width,
  height: productImages.height,
};

export async function selectImages(
  productIds: ReadonlyArray<number>,
  executor: DbOrTx = db,
) {
  if (productIds.length === 0) return [];
  return executor
    .select(imageColumns)
    .from(productImages)
    .where(inArray(productImages.productId, [...productIds]))
    .orderBy(asc(productImages.sort), asc(productImages.id));
}

export const toImage = (
  row: ImageDTO & { id: number; productId: number },
): ImageDTO => ({
  url: row.url,
  alt: row.alt,
  width: row.width,
  height: row.height,
});

/** Cards of the listed products among `ids`, in the order of `ids`. */
export async function selectCards(
  ids: ReadonlyArray<number>,
  now: Date,
): Promise<ProductCardDTO[]> {
  if (ids.length === 0) return [];
  const wanted = [...new Set(ids)];
  const [rows, images, variantRows] = await Promise.all([
    db
      .select({
        id: products.id,
        slug: products.slug,
        name: products.name,
        brandName: brands.name,
        ratingAvg: products.ratingAvg,
        ratingCount: products.ratingCount,
      })
      .from(products)
      .innerJoin(brands, eq(brands.id, products.brandId))
      .where(and(isListed(), inArray(products.id, wanted))),
    selectImages(wanted),
    db
      .select({
        id: variants.id,
        productId: variants.productId,
        price: variants.price,
        compareAtPrice: variants.compareAtPrice,
        stock: variants.stock,
      })
      .from(variants)
      .where(
        and(inArray(variants.productId, wanted), eq(variants.isActive, true)),
      )
      .orderBy(asc(variants.sort), asc(variants.id)),
  ]);
  const offers = await selectFlashOffers(
    variantRows.map((row) => row.id),
    now,
  );

  const imagesOf = groupBy(images, (row) => row.productId);
  const variantsOf = groupBy(variantRows, (row) => row.productId);
  const byId = new Map(rows.map((row) => [row.id, row]));

  return wanted.flatMap((id) => {
    const row = byId.get(id);
    const own = variantsOf.get(id) ?? [];
    const prices = cardPrices(
      own.map((variant) => ({
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        offer: offers.get(variant.id) ?? null,
      })),
      now.getTime(),
    );
    if (!row || !prices) return [];
    const [first, second] = imagesOf.get(id) ?? [];
    return [
      {
        ...row,
        image: first ? toImage(first) : null,
        hoverImage: second ? toImage(second) : null,
        price: prices.regular,
        flash: prices.flash,
        inStock: own.some((variant) => variant.stock > 0),
      },
    ];
  });
}
