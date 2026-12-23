import "server-only";

import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  like,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { db } from "@/lib/db/client";
import {
  auditLogs,
  banners,
  brands,
  categories,
  coupons,
  flashSales,
  orders,
  productQuestions,
  products,
  variants,
  returnRequests,
  reviews,
  users,
} from "@/lib/db/schema";
import {
  AUDIT_ENTITY_LABELS,
  type AuditEntity,
  type FieldChanges,
} from "@/lib/domain/audit";
import {
  choiceParam,
  dayParam,
  dayRange,
  idParam,
  textParam,
  type RawParams,
} from "@/lib/validation/admin/lists";

import { containing, pageOf, type PageOf } from "./paging";

/** Who changed what in the admin (PLAN 5.7). */

const ENTITIES = Object.keys(AUDIT_ENTITY_LABELS) as AuditEntity[];

export type AuditFilters = {
  q: string;
  /** Id of the person, as on the URL. */
  by: string | null;
  entity: AuditEntity | null;
  from: string | null;
  to: string | null;
};

export const readAuditFilters = (params: RawParams): AuditFilters => ({
  q: textParam(params.q),
  by: idParam(params.by)?.toString() ?? null,
  entity: choiceParam(params.entity, ENTITIES),
  from: dayParam(params.from),
  to: dayParam(params.to),
});

/** Everybody who has an entry, for the filter. */
export async function listAuditActors() {
  const actors = await db
    .selectDistinct({ id: auditLogs.actorId })
    .from(auditLogs)
    .where(isNotNull(auditLogs.actorId));
  const ids = actors.flatMap(({ id }) => (id === null ? [] : [id]));
  return ids.length === 0
    ? []
    : db
        .select({ id: users.id, fullName: users.fullName, email: users.email })
        .from(users)
        .where(inArray(users.id, ids))
        .orderBy(asc(users.fullName), asc(users.id));
}

type Named = { id: number; name: string; href?: string };

const query = (path: string, text: string): string =>
  `${path}?q=${encodeURIComponent(text)}`;

/**
 * Records by id with the name people know them by and the admin page that
 * shows them. One small query per kind that occurs on the page.
 */
const NAMES: Partial<Record<AuditEntity, (ids: number[]) => Promise<Named[]>>> =
  {
    order: async (ids) =>
      (
        await db
          .select({ id: orders.id, name: orders.code })
          .from(orders)
          .where(inArray(orders.id, ids))
      ).map((row) => ({ ...row, href: `/admin/orders/${row.name}` })),
    return_request: async (ids) =>
      (
        await db
          .select({ id: returnRequests.id, name: returnRequests.code })
          .from(returnRequests)
          .where(inArray(returnRequests.id, ids))
      ).map((row) => ({ ...row, href: `/admin/returns/${row.name}` })),
    product: async (ids) =>
      (
        await db
          .select({ id: products.id, name: products.name })
          .from(products)
          .where(inArray(products.id, ids))
      ).map((row) => ({ ...row, href: `/admin/products/${row.id}` })),
    category: async (ids) =>
      (
        await db
          .select({ id: categories.id, name: categories.name })
          .from(categories)
          .where(inArray(categories.id, ids))
      ).map((row) => ({ ...row, href: query("/admin/categories", row.name) })),
    brand: async (ids) =>
      (
        await db
          .select({ id: brands.id, name: brands.name })
          .from(brands)
          .where(inArray(brands.id, ids))
      ).map((row) => ({ ...row, href: query("/admin/brands", row.name) })),
    variant: async (ids) =>
      (
        await db
          .select({ id: variants.id, name: variants.sku })
          .from(variants)
          .where(inArray(variants.id, ids))
      ).map((row) => ({ ...row, href: `/admin/inventory?variant=${row.id}` })),
    coupon: async (ids) =>
      (
        await db
          .select({ id: coupons.id, name: coupons.code })
          .from(coupons)
          .where(inArray(coupons.id, ids))
      ).map((row) => ({ ...row, href: query("/admin/coupons", row.name) })),
    banner: async (ids) =>
      (
        await db
          .select({ id: banners.id, name: banners.title })
          .from(banners)
          .where(inArray(banners.id, ids))
      ).map((row) => ({ ...row, href: query("/admin/banners", row.name) })),
    flash_sale: async (ids) =>
      (
        await db
          .select({ id: flashSales.id, name: flashSales.name })
          .from(flashSales)
          .where(inArray(flashSales.id, ids))
      ).map((row) => ({ ...row, href: `/admin/flash-sales/${row.id}` })),
    user: async (ids) =>
      (
        await db
          .select({ id: users.id, name: users.email })
          .from(users)
          .where(inArray(users.id, ids))
      ).map((row) => ({ ...row, href: query("/admin/users", row.name) })),
    review: async (ids) =>
      (
        await db
          .select({ id: reviews.id, name: reviews.title })
          .from(reviews)
          .where(inArray(reviews.id, ids))
      ).map((row) => ({ ...row, href: query("/admin/reviews", row.name) })),
    product_question: async (ids) =>
      (
        await db
          .select({ id: productQuestions.id, name: productQuestions.question })
          .from(productQuestions)
          .where(inArray(productQuestions.id, ids))
      ).map((row) => ({
        ...row,
        // The search box takes 100 characters.
        href: query("/admin/questions", row.name.slice(0, 100).trim()),
      })),
  };

/** Most records one search text is looked up as; enough for a code or SKU. */
const SEARCH_LIMIT = 100;

/**
 * Entries about records whose code, SKU, name or email contains the text. The
 * log only stores ids, so the records are found first.
 */
async function aboutRecords(q: string): Promise<SQL | undefined> {
  const text = containing(q);
  const found = await Promise.all([
    db
      .select({ id: orders.id })
      .from(orders)
      .where(like(orders.code, text))
      .limit(SEARCH_LIMIT)
      .then((rows) => ["order", rows] as const),
    db
      .select({ id: returnRequests.id })
      .from(returnRequests)
      .where(like(returnRequests.code, text))
      .limit(SEARCH_LIMIT)
      .then((rows) => ["return_request", rows] as const),
    db
      .select({ id: products.id })
      .from(products)
      .where(like(products.name, text))
      .limit(SEARCH_LIMIT)
      .then((rows) => ["product", rows] as const),
    db
      .select({ id: variants.id })
      .from(variants)
      .where(like(variants.sku, text))
      .limit(SEARCH_LIMIT)
      .then((rows) => ["variant", rows] as const),
    db
      .select({ id: coupons.id })
      .from(coupons)
      .where(like(coupons.code, text))
      .limit(SEARCH_LIMIT)
      .then((rows) => ["coupon", rows] as const),
    db
      .select({ id: users.id })
      .from(users)
      .where(or(like(users.email, text), like(users.fullName, text)))
      .limit(SEARCH_LIMIT)
      .then((rows) => ["user", rows] as const),
  ]);
  return or(
    ...found.flatMap(([entity, rows]) =>
      rows.length === 0
        ? []
        : [
            and(
              eq(auditLogs.entityType, entity),
              inArray(
                auditLogs.entityId,
                rows.map(({ id }) => String(id)),
              ),
            ),
          ],
    ),
  );
}

async function auditFilterSql(filters: AuditFilters): Promise<SQL | undefined> {
  const { start, end } = dayRange(filters.from, filters.to);
  return and(
    filters.q === ""
      ? undefined
      : or(
          // JSON compares by bytes; searching should not mind the case.
          sql`LOWER(CAST(${auditLogs.changes} AS CHAR)) LIKE LOWER(${containing(filters.q)})`,
          await aboutRecords(filters.q),
        ),
    filters.by ? eq(auditLogs.actorId, Number(filters.by)) : undefined,
    filters.entity ? eq(auditLogs.entityType, filters.entity) : undefined,
    start ? gte(auditLogs.createdAt, start) : undefined,
    end ? lt(auditLogs.createdAt, end) : undefined,
  );
}

export type AuditRow = {
  id: number;
  at: number;
  /** null: a job of the system. */
  actor: { name: string; email: string } | null;
  ip: string | null;
  action: string;
  entityType: string;
  entityId: string;
  /** null: deleted since, or something without a name. */
  record: { name: string; href: string | null } | null;
  changes: FieldChanges;
};

export async function listAuditLog(
  filters: AuditFilters,
  page: number,
): Promise<PageOf<AuditRow>> {
  const where = await auditFilterSql(filters);
  return pageOf(
    page,
    () => db.$count(auditLogs, where),
    async ({ limit, offset }) => {
      const rows = await db
        .select({
          id: auditLogs.id,
          at: auditLogs.createdAt,
          actorName: users.fullName,
          actorEmail: users.email,
          ip: auditLogs.ip,
          action: auditLogs.action,
          entityType: auditLogs.entityType,
          entityId: auditLogs.entityId,
          changes: auditLogs.changes,
        })
        .from(auditLogs)
        .leftJoin(users, eq(users.id, auditLogs.actorId))
        .where(where)
        .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
        .limit(limit)
        .offset(offset);
      const recordOf = await namesOf(rows);
      return rows.map(({ actorName, actorEmail, ...row }) => ({
        ...row,
        at: row.at.getTime(),
        actor:
          actorName === null || actorEmail === null
            ? null
            : { name: actorName, email: actorEmail },
        record: recordOf(row),
        changes: row.changes ?? {},
      }));
    },
  );
}

type RecordRef = { entityType: string; entityId: string };

async function namesOf(rows: ReadonlyArray<RecordRef>) {
  const kinds = [...new Set(rows.map((row) => row.entityType))];
  const names = new Map<string, Named>();
  await Promise.all(
    kinds.map(async (kind) => {
      const ids = new Set(
        rows
          .filter(
            (row) => row.entityType === kind && /^\d+$/.test(row.entityId),
          )
          .map((row) => Number(row.entityId)),
      );
      const find = NAMES[kind as AuditEntity];
      if (!find || ids.size === 0) return;
      for (const named of await find([...ids])) {
        names.set(`${kind}:${named.id}`, named);
      }
    }),
  );
  return ({ entityType, entityId }: RecordRef): AuditRow["record"] => {
    const named = names.get(`${entityType}:${entityId}`);
    return named ? { name: named.name, href: named.href ?? null } : null;
  };
}
