import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
} from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";

import { db } from "@/lib/db/client";
import {
  banners,
  brands,
  categories,
  flashSaleItems,
  flashSales,
  productQuestions,
  products,
  reviews,
  users,
  variants,
} from "@/lib/db/schema";
import { compareSpecs, MAX_COMPARE } from "@/lib/domain/compare";
import { publicName } from "@/lib/domain/people";
import { stockInfo } from "@/lib/domain/stock";
import { normalize, searchTerms } from "@/lib/domain/text";
import { clampPage } from "@/lib/ui/pagination";

import { hasStock, isListed, SEARCH_STEPS } from "./catalog-search";
import type {
  BannerDTO,
  BrandDTO,
  CategoryDTO,
  CategoryNode,
  CompareDTO,
  FlashSaleDTO,
  FlashSalesDTO,
  HomeDTO,
  ProductCardDTO,
  ProductDetailDTO,
  QuestionDTO,
  ReviewPageDTO,
  SitemapDTO,
  SuggestionsDTO,
} from "./catalog-types";
import {
  groupBy,
  selectCards,
  selectFlashOffers,
  selectImages,
  toImage,
} from "./product-cards";

/**
 * Storefront reads (PLAN 8.1). Plain functions over the database with the
 * clock passed in, so they can be tested directly; pages use the cached
 * versions in `catalog.ts`. Only listed products ever leave this file.
 */

// Categories ---------------------------------------------------------------

/** Two-level menu of active categories. */
export async function selectCategoryTree(): Promise<CategoryNode[]> {
  const rows = await db
    .select({
      id: categories.id,
      parentId: categories.parentId,
      name: categories.name,
      slug: categories.slug,
    })
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.sort), asc(categories.id));
  const children = groupBy(rows, (row) => row.parentId);
  return (children.get(null) ?? []).map(({ id, name, slug }) => ({
    id,
    name,
    slug,
    children: (children.get(id) ?? []).map((child) => ({
      id: child.id,
      name: child.name,
      slug: child.slug,
    })),
  }));
}

/** Listed products per category id (own products only, not the children's). */
async function countByCategory(): Promise<Map<number, number>> {
  const rows = await db
    .select({ categoryId: products.categoryId, total: count() })
    .from(products)
    .where(isListed())
    .groupBy(products.categoryId);
  return new Map(rows.map((row) => [row.categoryId, row.total]));
}

export async function selectCategory(
  slug: string,
): Promise<CategoryDTO | null> {
  const parent = alias(categories, "parent");
  const [row] = await db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      description: categories.description,
      parentName: parent.name,
      parentSlug: parent.slug,
    })
    .from(categories)
    .leftJoin(parent, eq(parent.id, categories.parentId))
    .where(and(eq(categories.slug, slug), eq(categories.isActive, true)));
  if (!row) return null;

  const [childRows, counts] = await Promise.all([
    db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
      })
      .from(categories)
      .where(
        and(eq(categories.parentId, row.id), eq(categories.isActive, true)),
      )
      .orderBy(asc(categories.sort), asc(categories.id)),
    countByCategory(),
  ]);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    parent:
      row.parentName !== null && row.parentSlug !== null
        ? { name: row.parentName, slug: row.parentSlug }
        : null,
    children: childRows.map((child) => ({
      name: child.name,
      slug: child.slug,
      productCount: counts.get(child.id) ?? 0,
    })),
    scopeIds: [row.id, ...childRows.map((child) => child.id)],
  };
}

export async function selectCategorySlugs(): Promise<string[]> {
  const rows = await db
    .select({ slug: categories.slug })
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.id));
  return rows.map((row) => row.slug);
}

// Brands -------------------------------------------------------------------

/** Brands with at least one listed product, or the one named by `slug`. */
export async function selectBrands(slug?: string): Promise<BrandDTO[]> {
  const rows = await db
    .select({
      id: brands.id,
      name: brands.name,
      slug: brands.slug,
      description: brands.description,
      logoUrl: brands.logoUrl,
      productCount: count(products.id),
    })
    .from(brands)
    .leftJoin(products, and(eq(products.brandId, brands.id), isListed()))
    .where(slug === undefined ? undefined : eq(brands.slug, slug))
    .groupBy(brands.id)
    .orderBy(asc(brands.name));
  return slug === undefined ? rows.filter((row) => row.productCount > 0) : rows;
}

// Products -----------------------------------------------------------------

export async function selectProductSlugs(): Promise<string[]> {
  const rows = await db
    .select({ slug: products.slug })
    .from(products)
    .where(isListed())
    .orderBy(asc(products.id));
  return rows.map((row) => row.slug);
}

export async function selectProduct(
  slug: string,
  now: Date,
): Promise<ProductDetailDTO | null> {
  const parent = alias(categories, "parent");
  const [row] = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      shortDescription: products.shortDescription,
      description: products.description,
      specs: products.specs,
      seoTitle: products.seoTitle,
      seoDescription: products.seoDescription,
      ratingAvg: products.ratingAvg,
      ratingCount: products.ratingCount,
      soldCount: products.soldCount,
      brandName: brands.name,
      brandSlug: brands.slug,
      categoryId: categories.id,
      categoryName: categories.name,
      categorySlug: categories.slug,
      categoryActive: categories.isActive,
      parentName: parent.name,
      parentSlug: parent.slug,
      parentActive: parent.isActive,
    })
    .from(products)
    .innerJoin(brands, eq(brands.id, products.brandId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(parent, eq(parent.id, categories.parentId))
    .where(and(eq(products.slug, slug), isListed()));
  if (!row) return null;

  const [images, variantRows] = await Promise.all([
    selectImages([row.id]),
    db
      .select()
      .from(variants)
      .where(and(eq(variants.productId, row.id), eq(variants.isActive, true)))
      .orderBy(asc(variants.sort), asc(variants.id)),
  ]);
  const offers = await selectFlashOffers(
    variantRows.map((variant) => variant.id),
    now,
  );

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: { name: row.brandName, slug: row.brandSlug },
    category: {
      id: row.categoryId,
      name: row.categoryName,
      slug: row.categorySlug,
      hasPage: row.categoryActive,
      parent:
        row.parentActive && row.parentName !== null && row.parentSlug !== null
          ? { name: row.parentName, slug: row.parentSlug }
          : null,
    },
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    shortDescription: row.shortDescription,
    description: row.description,
    specs: row.specs,
    images: images.map(toImage),
    variants: variantRows.map((variant) => {
      const position = images.findIndex(
        (image) => image.id === variant.imageId,
      );
      return {
        id: variant.id,
        sku: variant.sku,
        name: variant.name,
        options: variant.options,
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        stock: stockInfo(variant.stock),
        inStock: variant.stock > 0,
        imageIndex: position === -1 ? null : position,
        offer: offers.get(variant.id) ?? null,
      };
    }),
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    soldCount: row.soldCount,
    asOf: now.getTime(),
  };
}

/** Best sellers of the same category, without the product itself (PLAN 8.1). */
export async function selectRelated(
  product: { id: number; categoryId: number },
  now: Date,
  limit = 4,
): Promise<ProductCardDTO[]> {
  const rows = await db
    .select({ id: products.id })
    .from(products)
    .where(
      and(
        isListed(),
        eq(products.categoryId, product.categoryId),
        ne(products.id, product.id),
      ),
    )
    .orderBy(desc(products.soldCount), desc(products.id))
    .limit(limit);
  return selectCards(
    rows.map((row) => row.id),
    now,
  );
}

// Reviews and questions ------------------------------------------------------

export const REVIEWS_PER_PAGE = 5;

export async function selectReviews(
  productId: number,
  { stars, page }: { stars: number | null; page: number },
): Promise<ReviewPageDTO> {
  const published = and(
    eq(reviews.productId, productId),
    eq(reviews.status, "published"),
  );
  const starRows = await db
    .select({ rating: reviews.rating, total: count() })
    .from(reviews)
    .innerJoin(products, eq(products.id, reviews.productId))
    .where(and(published, isListed()))
    .groupBy(reviews.rating);
  const totalFor = (star: number) =>
    starRows.find((row) => row.rating === star)?.total ?? 0;
  const perStar: ReviewPageDTO["perStar"] = [
    totalFor(1),
    totalFor(2),
    totalFor(3),
    totalFor(4),
    totalFor(5),
  ];
  const total =
    stars === null
      ? perStar.reduce((sum, value) => sum + value, 0)
      : totalFor(stars);
  const totalPages = Math.max(1, Math.ceil(total / REVIEWS_PER_PAGE));
  const current = clampPage(page, totalPages);

  const rows =
    total === 0
      ? []
      : await db
          .select({
            id: reviews.id,
            rating: reviews.rating,
            title: reviews.title,
            body: reviews.body,
            fullName: users.fullName,
            createdAt: reviews.createdAt,
            adminReply: reviews.adminReply,
          })
          .from(reviews)
          .innerJoin(users, eq(users.id, reviews.userId))
          .where(
            and(
              published,
              stars === null ? undefined : eq(reviews.rating, stars),
            ),
          )
          .orderBy(desc(reviews.createdAt), desc(reviews.id))
          .limit(REVIEWS_PER_PAGE)
          .offset((current - 1) * REVIEWS_PER_PAGE);

  return {
    items: rows.map(({ fullName, createdAt, ...review }) => ({
      ...review,
      author: publicName(fullName),
      createdAt: createdAt.getTime(),
    })),
    total,
    page: current,
    totalPages,
    perStar,
  };
}

/** Published questions; a question is public only once answered (PLAN 5.6). */
export async function selectQuestions(
  productId: number,
  limit = 20,
): Promise<QuestionDTO[]> {
  const rows = await db
    .select({
      id: productQuestions.id,
      question: productQuestions.question,
      fullName: users.fullName,
      askedAt: productQuestions.createdAt,
      answer: productQuestions.answer,
      answeredAt: productQuestions.answeredAt,
    })
    .from(productQuestions)
    .innerJoin(users, eq(users.id, productQuestions.userId))
    .where(
      and(
        eq(productQuestions.productId, productId),
        eq(productQuestions.status, "published"),
        isNotNull(productQuestions.answer),
      ),
    )
    .orderBy(desc(productQuestions.answeredAt), desc(productQuestions.id))
    .limit(limit);
  return rows.flatMap((row) =>
    row.answer === null
      ? []
      : [
          {
            id: row.id,
            question: row.question,
            author: publicName(row.fullName),
            askedAt: row.askedAt.getTime(),
            answer: row.answer,
            answeredAt: (row.answeredAt ?? row.askedAt).getTime(),
          },
        ],
  );
}

// Flash sales ----------------------------------------------------------------

/** Running and upcoming flash sales, soonest first (PLAN 8.1 `/flash-sale`). */
export async function selectFlashSales(
  now: Date,
  limit = 6,
): Promise<FlashSalesDTO> {
  const sales = await db
    .select({
      id: flashSales.id,
      name: flashSales.name,
      startsAt: flashSales.startsAt,
      endsAt: flashSales.endsAt,
    })
    .from(flashSales)
    .where(and(eq(flashSales.isActive, true), gt(flashSales.endsAt, now)))
    .orderBy(asc(flashSales.startsAt), asc(flashSales.id))
    .limit(limit);
  if (sales.length === 0) return { sales: [], asOf: now.getTime() };

  const rows = await db
    .select({
      id: flashSaleItems.id,
      flashSaleId: flashSaleItems.flashSaleId,
      productId: products.id,
      slug: products.slug,
      name: products.name,
      sku: variants.sku,
      variantName: variants.name,
      imageId: variants.imageId,
      price: variants.price,
      salePrice: flashSaleItems.salePrice,
      quota: flashSaleItems.quota,
      sold: flashSaleItems.sold,
      stock: variants.stock,
    })
    .from(flashSaleItems)
    .innerJoin(variants, eq(variants.id, flashSaleItems.variantId))
    .innerJoin(products, eq(products.id, variants.productId))
    .where(
      and(
        inArray(
          flashSaleItems.flashSaleId,
          sales.map((sale) => sale.id),
        ),
        eq(variants.isActive, true),
        isListed(),
      ),
    )
    .orderBy(asc(flashSaleItems.id));
  const images = await selectImages([
    ...new Set(rows.map((row) => row.productId)),
  ]);
  const imagesOf = groupBy(images, (image) => image.productId);
  const itemsOf = groupBy(rows, (row) => row.flashSaleId);

  return {
    sales: sales
      .map((sale): FlashSaleDTO => ({
        id: sale.id,
        name: sale.name,
        startsAt: sale.startsAt.getTime(),
        endsAt: sale.endsAt.getTime(),
        items: (itemsOf.get(sale.id) ?? []).map((row) => {
          const own = imagesOf.get(row.productId) ?? [];
          const image =
            own.find((item) => item.id === row.imageId) ?? own[0] ?? null;
          const other = own.find((item) => item !== image);
          return {
            id: row.id,
            productId: row.productId,
            slug: row.slug,
            sku: row.sku,
            name: row.name,
            variantName: row.variantName,
            image: image ? toImage(image) : null,
            hoverImage: other ? toImage(other) : null,
            price: row.price,
            salePrice: row.salePrice,
            quota: row.quota,
            sold: row.sold,
            inStock: row.stock > 0,
          };
        }),
      }))
      .filter((sale) => sale.items.length > 0),
    asOf: now.getTime(),
  };
}

// Home -----------------------------------------------------------------------

async function selectBanners(
  placement: "home_hero" | "home_strip",
  now: Date,
  limit: number,
): Promise<BannerDTO[]> {
  return db
    .select({
      id: banners.id,
      title: banners.title,
      subtitle: banners.subtitle,
      imageUrl: banners.imageUrl,
      linkUrl: banners.linkUrl,
    })
    .from(banners)
    .where(
      and(
        eq(banners.placement, placement),
        eq(banners.isActive, true),
        or(isNull(banners.startsAt), lte(banners.startsAt, now)),
        or(isNull(banners.endsAt), gt(banners.endsAt, now)),
      ),
    )
    .orderBy(asc(banners.sort), asc(banners.id))
    .limit(limit);
}

export const HOME_PRODUCTS = 8;

export async function selectHome(now: Date): Promise<HomeDTO> {
  const available = and(isListed(), hasStock());
  const [hero, strip, tree, counts, bestRows, newRows, brandList] =
    await Promise.all([
      selectBanners("home_hero", now, 2),
      selectBanners("home_strip", now, 1),
      selectCategoryTree(),
      countByCategory(),
      db
        .select({ id: products.id, categoryId: products.categoryId })
        .from(products)
        .where(available)
        .orderBy(desc(products.soldCount), desc(products.id)),
      db
        .select({ id: products.id })
        .from(products)
        .where(available)
        .orderBy(desc(products.publishedAt), desc(products.id))
        .limit(HOME_PRODUCTS),
      selectBrands(),
    ]);

  // Each category is pictured by its best seller.
  const groups = tree.map((node) => {
    const ids = [node.id, ...node.children.map((child) => child.id)];
    return {
      node,
      productCount: ids.reduce((sum, id) => sum + (counts.get(id) ?? 0), 0),
      coverId: bestRows.find((row) => ids.includes(row.categoryId))?.id,
    };
  });
  const [bestSellers, newArrivals, covers] = await Promise.all([
    selectCards(
      bestRows.slice(0, HOME_PRODUCTS).map((row) => row.id),
      now,
    ),
    selectCards(
      newRows.map((row) => row.id),
      now,
    ),
    selectImages(
      groups.flatMap((group) =>
        group.coverId === undefined ? [] : [group.coverId],
      ),
    ),
  ]);

  return {
    hero,
    strip: strip[0] ?? null,
    categories: groups
      .filter((group) => group.productCount > 0)
      .map(({ node, productCount, coverId }) => {
        const cover = covers.find((image) => image.productId === coverId);
        return {
          name: node.name,
          slug: node.slug,
          productCount,
          image: cover ? toImage(cover) : null,
          children: node.children.map(({ name, slug }) => ({ name, slug })),
        };
      }),
    bestSellers,
    newArrivals,
    brands: brandList,
    asOf: now.getTime(),
  };
}

// Autocomplete ---------------------------------------------------------------

export const SUGGESTED_PRODUCTS = 6;
export const SUGGESTED_CATEGORIES = 3;

/** `/api/search/suggest` (PLAN 6.12). */
export async function selectSuggestions(
  q: string,
  now: Date,
): Promise<SuggestionsDTO> {
  let ids: number[] = [];
  for (const { build } of SEARCH_STEPS) {
    const clause = build(q);
    if (!clause) continue;
    const rows = await db
      .select({ id: products.id })
      .from(products)
      .where(and(isListed(), clause.where))
      .orderBy(
        ...(clause.score ? [desc(clause.score)] : []),
        desc(products.soldCount),
        desc(products.id),
      )
      .limit(SUGGESTED_PRODUCTS);
    ids = rows.map((row) => row.id);
    if (ids.length > 0) break;
  }

  const [cards, tree] = await Promise.all([
    selectCards(ids, now),
    selectCategoryTree(),
  ]);
  const terms = searchTerms(q);
  const matching = tree
    .flatMap((node) => [node, ...node.children])
    .filter((category) => {
      const words = normalize(category.name).split(/[^a-z0-9]+/);
      return (
        terms.length > 0 &&
        terms.every((term) => words.some((word) => word.startsWith(term)))
      );
    });

  return {
    products: cards.map(({ id, slug, name, image, price, flash }) => ({
      id,
      slug,
      name,
      image,
      price,
      flash,
    })),
    categories: matching
      .slice(0, SUGGESTED_CATEGORIES)
      .map(({ name, slug }) => ({ name, slug })),
    asOf: now.getTime(),
  };
}

// Compare --------------------------------------------------------------------

export async function selectCompare(
  ids: ReadonlyArray<number>,
  now: Date,
): Promise<CompareDTO> {
  const cards = await selectCards(ids.slice(0, MAX_COMPARE), now);
  const rows =
    cards.length === 0
      ? []
      : await db
          .select({
            id: products.id,
            specs: products.specs,
            brandSlug: brands.slug,
            categoryName: categories.name,
          })
          .from(products)
          .innerJoin(brands, eq(brands.id, products.brandId))
          .innerJoin(categories, eq(categories.id, products.categoryId))
          .where(
            inArray(
              products.id,
              cards.map((card) => card.id),
            ),
          );
  const details = new Map(rows.map((row) => [row.id, row]));
  return {
    products: cards.map((card) => ({
      ...card,
      brandSlug: details.get(card.id)?.brandSlug ?? "",
      categoryName: details.get(card.id)?.categoryName ?? "",
    })),
    groups: compareSpecs(
      cards.map((card) => details.get(card.id)?.specs ?? []),
    ),
    asOf: now.getTime(),
  };
}

// Sitemap --------------------------------------------------------------------

export async function selectSitemap(): Promise<SitemapDTO> {
  const [categoryRows, brandRows, productRows] = await Promise.all([
    db
      .select({ slug: categories.slug, updatedAt: categories.updatedAt })
      .from(categories)
      .where(eq(categories.isActive, true))
      .orderBy(asc(categories.id)),
    db
      .select({ slug: brands.slug, updatedAt: brands.updatedAt })
      .from(brands)
      .orderBy(asc(brands.id)),
    db
      .select({ slug: products.slug, updatedAt: products.updatedAt })
      .from(products)
      .where(isListed())
      .orderBy(asc(products.id)),
  ]);
  const plain = (row: { slug: string; updatedAt: Date }) => ({
    slug: row.slug,
    updatedAt: row.updatedAt.getTime(),
  });
  return {
    categories: categoryRows.map(plain),
    brands: brandRows.map(plain),
    products: productRows.map(plain),
  };
}
