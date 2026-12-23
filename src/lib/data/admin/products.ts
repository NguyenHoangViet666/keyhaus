import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  inArray,
  like,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";

import { db } from "@/lib/db/client";
import {
  brands,
  categories,
  flashSaleItems,
  orderItems,
  productAttributes,
  productImages,
  productQuestions,
  products,
  reviews,
  variants,
  type ProductSpec,
} from "@/lib/db/schema";
import {
  PRODUCT_ATTRIBUTE_KEYS,
  PRODUCT_STATUSES,
  type ProductAttributeKey,
  type ProductStatus,
} from "@/lib/domain/enums";
import { optionGroups } from "@/lib/domain/variant-options";
import { normalize } from "@/lib/domain/text";
import {
  choiceParam,
  idParam,
  textParam,
  type RawParams,
} from "@/lib/validation/admin/lists";

import { containing, pageOf, type PageOf } from "./paging";

export type ProductFilters = {
  q: string;
  status: ProductStatus | null;
  category: string | null;
  brand: string | null;
};

export const readProductFilters = (params: RawParams): ProductFilters => ({
  q: textParam(params.q),
  status: choiceParam(params.status, PRODUCT_STATUSES),
  category: idParam(params.category)?.toString() ?? null,
  brand: idParam(params.brand)?.toString() ?? null,
});

export type AdminProductRow = {
  id: number;
  slug: string;
  name: string;
  brand: string;
  category: string;
  status: ProductStatus;
  minPrice: number;
  maxPrice: number;
  image: string | null;
  variants: number;
  activeVariants: number;
  stock: number;
  soldCount: number;
};

export function listProducts(
  filters: ProductFilters,
  page: number,
): Promise<PageOf<AdminProductRow>> {
  const where = and(
    filters.q === ""
      ? undefined
      : or(
          like(products.searchText, containing(normalize(filters.q))),
          like(products.slug, containing(filters.q)),
          exists(
            db
              .select({ one: sql`1` })
              .from(variants)
              .where(
                and(
                  eq(variants.productId, products.id),
                  like(variants.sku, containing(filters.q)),
                ),
              ),
          ),
        ),
    filters.status ? eq(products.status, filters.status) : undefined,
    filters.brand ? eq(products.brandId, Number(filters.brand)) : undefined,
    filters.category
      ? or(
          eq(products.categoryId, Number(filters.category)),
          // A parent category stands for its children too.
          inArray(
            products.categoryId,
            db
              .select({ id: categories.id })
              .from(categories)
              .where(eq(categories.parentId, Number(filters.category))),
          ),
        )
      : undefined,
  );
  return pageOf(
    page,
    () => db.$count(products, where),
    async ({ limit, offset }) => {
      const rows = await db
        .select({
          id: products.id,
          slug: products.slug,
          name: products.name,
          brand: brands.name,
          category: categories.name,
          status: products.status,
          minPrice: products.minPrice,
          maxPrice: products.maxPrice,
          soldCount: products.soldCount,
        })
        .from(products)
        .innerJoin(brands, eq(brands.id, products.brandId))
        .innerJoin(categories, eq(categories.id, products.categoryId))
        .where(where)
        .orderBy(desc(products.updatedAt), desc(products.id))
        .limit(limit)
        .offset(offset);
      const ids = rows.map((row) => row.id);
      const [counts, images] = await Promise.all([
        db
          .select({
            productId: variants.productId,
            total: count(),
            active: sql`SUM(${variants.isActive})`.mapWith(Number),
            stock: sql`SUM(${variants.stock})`.mapWith(Number),
          })
          .from(variants)
          .where(inArray(variants.productId, ids))
          .groupBy(variants.productId),
        db
          .select({
            productId: productImages.productId,
            url: productImages.url,
          })
          .from(productImages)
          .where(inArray(productImages.productId, ids))
          .orderBy(asc(productImages.sort), asc(productImages.id)),
      ]);
      return rows.map((row) => {
        const own = counts.find((entry) => entry.productId === row.id);
        return {
          ...row,
          image:
            images.find((image) => image.productId === row.id)?.url ?? null,
          variants: own?.total ?? 0,
          activeVariants: own?.active ?? 0,
          stock: own?.stock ?? 0,
        };
      });
    },
  );
}

export type AdminVariantDTO = {
  id: number;
  sku: string;
  /** One value per option, in the order of `options` of the product. */
  values: string[];
  price: number;
  compareAtPrice: number | null;
  weightG: number;
  stock: number;
  isActive: boolean;
  imageId: number | null;
  /** Nobody bought it and no flash sale has it. */
  removable: boolean;
};

export type AdminProductDTO = {
  id: number;
  slug: string;
  name: string;
  brandId: number;
  categoryId: number;
  status: ProductStatus;
  shortDescription: string;
  description: string;
  seoTitle: string | null;
  seoDescription: string | null;
  specs: ProductSpec[];
  options: string[];
  variants: AdminVariantDTO[];
  images: Array<{ id: number; url: string; alt: string }>;
  attributes: Array<{ key: ProductAttributeKey; value: string }>;
  /** Why it cannot be deleted; null = it can. */
  keptBecause: string | null;
};

export async function getAdminProduct(
  id: number,
): Promise<AdminProductDTO | null> {
  const [product] = await db.select().from(products).where(eq(products.id, id));
  if (!product) return null;
  const [rows, images, attributes, ordered, onSale, asked, rated] =
    await Promise.all([
      db
        .select()
        .from(variants)
        .where(eq(variants.productId, id))
        .orderBy(asc(variants.sort), asc(variants.id)),
      db
        .select({
          id: productImages.id,
          url: productImages.url,
          alt: productImages.alt,
        })
        .from(productImages)
        .where(eq(productImages.productId, id))
        .orderBy(asc(productImages.sort), asc(productImages.id)),
      db
        .select({
          key: productAttributes.attrKey,
          value: productAttributes.attrValue,
        })
        .from(productAttributes)
        .where(eq(productAttributes.productId, id))
        .orderBy(asc(productAttributes.id)),
      db
        .selectDistinct({ id: orderItems.variantId })
        .from(orderItems)
        .where(eq(orderItems.productId, id)),
      db
        .selectDistinct({ id: flashSaleItems.variantId })
        .from(flashSaleItems)
        .innerJoin(variants, eq(variants.id, flashSaleItems.variantId))
        .where(eq(variants.productId, id)),
      db.$count(productQuestions, eq(productQuestions.productId, id)),
      db.$count(reviews, eq(reviews.productId, id)),
    ]);
  const inUse = new Set([...ordered, ...onSale].map((row) => row.id));
  const options = optionGroups(
    rows.map((row) => ({ ...row, inStock: true })),
  ).map((group) => group.name);

  return {
    id,
    slug: product.slug,
    name: product.name,
    brandId: product.brandId,
    categoryId: product.categoryId,
    status: product.status,
    shortDescription: product.shortDescription,
    description: product.description,
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription,
    specs: product.specs,
    options,
    variants: rows.map((row) => ({
      id: row.id,
      sku: row.sku,
      values: options.map((name) => row.options[name] ?? ""),
      price: row.price,
      compareAtPrice: row.compareAtPrice,
      weightG: row.weightG,
      stock: row.stock,
      isActive: row.isActive,
      imageId: row.imageId,
      removable: !inUse.has(row.id),
    })),
    images,
    attributes: attributes.flatMap(({ key, value }) => {
      const known = PRODUCT_ATTRIBUTE_KEYS.find((name) => name === key);
      return known ? [{ key: known, value }] : [];
    }),
    keptBecause:
      ordered.length > 0
        ? "Sản phẩm đã có trong đơn hàng"
        : onSale.length > 0
          ? "Sản phẩm đang nằm trong flash sale"
          : asked + rated > 0
            ? "Sản phẩm đã có câu hỏi hoặc đánh giá của khách"
            : null,
  };
}

export type Choice = { value: string; label: string };

/** Categories as a tree in one list, children behind their parent. */
export async function categoryChoices(): Promise<Choice[]> {
  const parent = alias(categories, "parent");
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      parentId: categories.parentId,
      parentName: parent.name,
    })
    .from(categories)
    .leftJoin(parent, eq(parent.id, categories.parentId))
    .orderBy(
      sql`COALESCE(${parent.sort}, ${categories.sort})`,
      sql`COALESCE(${categories.parentId}, ${categories.id})`,
      sql`${categories.parentId} IS NOT NULL`,
      asc(categories.sort),
      asc(categories.id),
    );
  return rows.map((row) => ({
    value: String(row.id),
    label: row.parentName ? `${row.parentName} > ${row.name}` : row.name,
  }));
}

export async function brandChoices(): Promise<Choice[]> {
  const rows = await db
    .select({ id: brands.id, name: brands.name })
    .from(brands)
    .orderBy(asc(brands.name));
  return rows.map((row) => ({ value: String(row.id), label: row.name }));
}

/** Values already in use per attribute, so that filters stay tidy. */
export async function attributeValues(): Promise<
  Record<ProductAttributeKey, string[]>
> {
  const rows = await db
    .selectDistinct({
      key: productAttributes.attrKey,
      value: productAttributes.attrValue,
    })
    .from(productAttributes)
    .orderBy(asc(productAttributes.attrValue));
  return Object.fromEntries(
    PRODUCT_ATTRIBUTE_KEYS.map((key) => [
      key,
      rows.filter((row) => row.key === key).map((row) => row.value),
    ]),
  ) as Record<ProductAttributeKey, string[]>;
}
