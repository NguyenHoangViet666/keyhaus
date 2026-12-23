import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  like,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { AnyMySqlColumn } from "drizzle-orm/mysql-core";

import { db } from "@/lib/db/client";
import {
  banners,
  coupons,
  flashSaleItems,
  flashSales,
  orderItems,
  products,
  variants,
} from "@/lib/db/schema";
import {
  BANNER_PLACEMENTS,
  COUPON_TYPES,
  type BannerPlacement,
  type CouponType,
} from "@/lib/domain/enums";
import { PHASES, phaseOf, type Phase } from "@/lib/domain/schedule";
import { normalize } from "@/lib/domain/text";
import {
  choiceParam,
  textParam,
  type RawParams,
} from "@/lib/validation/admin/lists";

import { containing, pageOf, type PageOf } from "./paging";

/** Lists of coupons, banners and flash sales. `now` decides their phase. */

type Schedule = Record<"isActive" | "startsAt" | "endsAt", AnyMySqlColumn>;

/** `phaseOf` in SQL. */
function inPhase(table: Schedule, phase: Phase, now: Date): SQL | undefined {
  const ended = lte(table.endsAt, now);
  const open = or(isNull(table.endsAt), gt(table.endsAt, now));
  const started = or(isNull(table.startsAt), lte(table.startsAt, now));
  switch (phase) {
    case "ended":
      return ended;
    case "off":
      return and(open, eq(table.isActive, false));
    case "upcoming":
      return and(open, eq(table.isActive, true), gt(table.startsAt, now));
    case "running":
      return and(open, eq(table.isActive, true), started);
  }
}

const epoch = (date: Date | null): number | null => date?.getTime() ?? null;

const scheduleOf = <T extends Date | null>(
  row: { isActive: boolean; startsAt: T; endsAt: T },
  now: Date,
) => {
  const window = {
    isActive: row.isActive,
    startsAt: epoch(row.startsAt),
    endsAt: epoch(row.endsAt),
  };
  return { ...window, phase: phaseOf(window, now.getTime()) };
};

// Coupons ---------------------------------------------------------------------

export type CouponFilters = {
  q: string;
  phase: Phase | null;
  type: CouponType | null;
};

export const readCouponFilters = (params: RawParams): CouponFilters => ({
  q: textParam(params.q),
  phase: choiceParam(params.phase, PHASES),
  type: choiceParam(params.type, COUPON_TYPES),
});

export type AdminCouponRow = {
  id: number;
  code: string;
  description: string;
  type: CouponType;
  value: number;
  maxDiscount: number | null;
  minSubtotal: number;
  usageLimit: number | null;
  perUserLimit: number;
  usedCount: number;
  appliesToFlashSale: boolean;
  isActive: boolean;
  startsAt: number | null;
  endsAt: number | null;
  phase: Phase;
};

export function listCoupons(
  filters: CouponFilters,
  page: number,
  now: Date,
): Promise<PageOf<AdminCouponRow>> {
  const where = and(
    filters.q === ""
      ? undefined
      : or(
          like(coupons.code, containing(filters.q)),
          like(coupons.description, containing(filters.q)),
        ),
    filters.type ? eq(coupons.type, filters.type) : undefined,
    filters.phase ? inPhase(coupons, filters.phase, now) : undefined,
  );
  return pageOf(
    page,
    () => db.$count(coupons, where),
    async ({ limit, offset }) => {
      const rows = await db
        .select()
        .from(coupons)
        .where(where)
        .orderBy(desc(coupons.id))
        .limit(limit)
        .offset(offset);
      return rows.map((row) => ({
        id: row.id,
        code: row.code,
        description: row.description,
        type: row.type,
        value: row.value,
        maxDiscount: row.maxDiscount,
        minSubtotal: row.minSubtotal,
        usageLimit: row.usageLimit,
        perUserLimit: row.perUserLimit,
        usedCount: row.usedCount,
        appliesToFlashSale: row.appliesToFlashSale,
        ...scheduleOf(row, now),
      }));
    },
  );
}

// Banners ---------------------------------------------------------------------

export const PLACEMENT_LABELS: Record<BannerPlacement, string> = {
  home_hero: "Đầu trang chủ",
  home_strip: "Dải giữa trang chủ",
};

export type BannerFilters = {
  q: string;
  placement: BannerPlacement | null;
  phase: Phase | null;
};

export const readBannerFilters = (params: RawParams): BannerFilters => ({
  q: textParam(params.q),
  placement: choiceParam(params.placement, BANNER_PLACEMENTS),
  phase: choiceParam(params.phase, PHASES),
});

export type AdminBannerRow = {
  id: number;
  title: string;
  subtitle: string;
  imageUrl: string;
  linkUrl: string;
  placement: BannerPlacement;
  sort: number;
  isActive: boolean;
  startsAt: number | null;
  endsAt: number | null;
  phase: Phase;
};

export function listBanners(
  filters: BannerFilters,
  page: number,
  now: Date,
): Promise<PageOf<AdminBannerRow>> {
  const where = and(
    filters.q === ""
      ? undefined
      : or(
          like(banners.title, containing(filters.q)),
          like(banners.linkUrl, containing(filters.q)),
        ),
    filters.placement ? eq(banners.placement, filters.placement) : undefined,
    filters.phase ? inPhase(banners, filters.phase, now) : undefined,
  );
  return pageOf(
    page,
    () => db.$count(banners, where),
    async ({ limit, offset }) => {
      const rows = await db
        .select()
        .from(banners)
        .where(where)
        .orderBy(asc(banners.placement), asc(banners.sort), asc(banners.id))
        .limit(limit)
        .offset(offset);
      return rows.map((row) => ({
        id: row.id,
        title: row.title,
        subtitle: row.subtitle,
        imageUrl: row.imageUrl,
        linkUrl: row.linkUrl,
        placement: row.placement,
        sort: row.sort,
        ...scheduleOf(row, now),
      }));
    },
  );
}

// Flash sales -----------------------------------------------------------------

export type FlashSaleFilters = { q: string; phase: Phase | null };

export const readFlashSaleFilters = (params: RawParams): FlashSaleFilters => ({
  q: textParam(params.q),
  phase: choiceParam(params.phase, PHASES),
});

export type AdminFlashSaleRow = {
  id: number;
  name: string;
  isActive: boolean;
  startsAt: number;
  endsAt: number;
  phase: Phase;
  items: number;
  quota: number;
  sold: number;
};

const saleRow = (row: typeof flashSales.$inferSelect, now: Date) => ({
  id: row.id,
  name: row.name,
  ...scheduleOf(row, now),
  startsAt: row.startsAt.getTime(),
  endsAt: row.endsAt.getTime(),
});

export function listFlashSales(
  filters: FlashSaleFilters,
  page: number,
  now: Date,
): Promise<PageOf<AdminFlashSaleRow>> {
  const where = and(
    filters.q === "" ? undefined : like(flashSales.name, containing(filters.q)),
    filters.phase ? inPhase(flashSales, filters.phase, now) : undefined,
  );
  return pageOf(
    page,
    () => db.$count(flashSales, where),
    async ({ limit, offset }) => {
      const rows = await db
        .select()
        .from(flashSales)
        .where(where)
        .orderBy(desc(flashSales.startsAt), desc(flashSales.id))
        .limit(limit)
        .offset(offset);
      const totals =
        rows.length === 0
          ? []
          : await db
              .select({
                id: flashSaleItems.flashSaleId,
                items: count(),
                quota: sql`SUM(${flashSaleItems.quota})`.mapWith(Number),
                sold: sql`SUM(${flashSaleItems.sold})`.mapWith(Number),
              })
              .from(flashSaleItems)
              .where(
                inArray(
                  flashSaleItems.flashSaleId,
                  rows.map((row) => row.id),
                ),
              )
              .groupBy(flashSaleItems.flashSaleId);
      return rows.map((row) => {
        const total = totals.find(({ id }) => id === row.id);
        return {
          ...saleRow(row, now),
          items: total?.items ?? 0,
          quota: total?.quota ?? 0,
          sold: total?.sold ?? 0,
        };
      });
    },
  );
}

export type AdminFlashItem = {
  variantId: number;
  productId: number;
  product: string;
  variant: string;
  sku: string;
  price: number;
  stock: number;
  salePrice: number;
  quota: number;
  sold: number;
  /** Variant and product are on sale; otherwise customers do not see it. */
  selling: boolean;
  /** Orders point at this line, so it has to stay. */
  bought: boolean;
};

export type AdminFlashSaleDTO = Omit<
  AdminFlashSaleRow,
  "items" | "quota" | "sold"
> & { items: AdminFlashItem[] };

const variantColumns = {
  variantId: variants.id,
  productId: products.id,
  product: products.name,
  variant: variants.name,
  sku: variants.sku,
  price: variants.price,
  stock: variants.stock,
};

export async function getFlashSale(
  id: number,
  now: Date,
): Promise<AdminFlashSaleDTO | null> {
  const [sale] = await db
    .select()
    .from(flashSales)
    .where(eq(flashSales.id, id));
  if (!sale) return null;
  const rows = await db
    .select({
      ...variantColumns,
      id: flashSaleItems.id,
      salePrice: flashSaleItems.salePrice,
      quota: flashSaleItems.quota,
      sold: flashSaleItems.sold,
      isActive: variants.isActive,
      status: products.status,
    })
    .from(flashSaleItems)
    .innerJoin(variants, eq(variants.id, flashSaleItems.variantId))
    .innerJoin(products, eq(products.id, variants.productId))
    .where(eq(flashSaleItems.flashSaleId, id))
    .orderBy(asc(flashSaleItems.id));
  const orderedIds =
    rows.length === 0
      ? []
      : await db
          .selectDistinct({ id: orderItems.flashSaleItemId })
          .from(orderItems)
          .where(
            inArray(
              orderItems.flashSaleItemId,
              rows.map((row) => row.id),
            ),
          );
  const ordered = new Set(orderedIds.map((row) => row.id));
  return {
    ...saleRow(sale, now),
    items: rows.map(({ id: itemId, isActive, status, ...row }) => ({
      ...row,
      selling: isActive && status === "active",
      bought: ordered.has(itemId),
    })),
  };
}

export type FlashCandidate = Pick<AdminFlashItem, keyof typeof variantColumns>;

export const CANDIDATE_LIMIT = 20;

/** Variants on sale that match and are not in the flash sale yet. */
export function findFlashCandidates(
  q: string,
  taken: ReadonlyArray<number>,
): Promise<FlashCandidate[]> {
  if (q === "") return Promise.resolve([]);
  return db
    .select(variantColumns)
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(
      and(
        eq(variants.isActive, true),
        eq(products.status, "active"),
        or(
          like(variants.sku, containing(q)),
          like(products.searchText, containing(normalize(q))),
        ),
        taken.length > 0 ? notInArray(variants.id, [...taken]) : undefined,
      ),
    )
    .orderBy(asc(products.name), asc(variants.sort), asc(variants.id))
    .limit(CANDIDATE_LIMIT);
}
