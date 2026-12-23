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
  not,
  or,
  type SQL,
} from "drizzle-orm";

import { db } from "@/lib/db/client";
import {
  inventoryMovements,
  orders,
  products,
  returnRequests,
  stockSubscriptions,
  users,
  variants,
} from "@/lib/db/schema";
import type { InventoryReason } from "@/lib/domain/enums";
import { LOW_STOCK_THRESHOLD } from "@/lib/domain/stock";
import { normalize } from "@/lib/domain/text";
import {
  choiceParam,
  textParam,
  type RawParams,
} from "@/lib/validation/admin/lists";

import { containing, pageOf, type PageOf } from "./paging";

export const STOCK_FILTERS = {
  low: `Sắp hết, từ ${LOW_STOCK_THRESHOLD} trở xuống`,
  out: "Đã hết",
  in: `Còn trên ${LOW_STOCK_THRESHOLD}`,
} as const;
type StockFilter = keyof typeof STOCK_FILTERS;

export const SELLING_FILTERS = {
  yes: "Đang bán",
  no: "Không bán",
} as const;

export type InventoryFilters = {
  q: string;
  stock: StockFilter | null;
  selling: keyof typeof SELLING_FILTERS | null;
};

export function readInventoryFilters(params: RawParams): InventoryFilters {
  const stock = choiceParam(params.stock, ["low", "out", "in"]);
  return {
    q: textParam(params.q),
    stock,
    // Running low only matters for what is on sale (PLAN 6.7).
    selling:
      choiceParam(params.selling, ["yes", "no"]) ??
      (stock === "low" ? "yes" : null),
  };
}

export type AdminStockRow = {
  id: number;
  productId: number;
  product: string;
  variant: string;
  sku: string;
  stock: number;
  /** Both the variant and its product are on sale. */
  selling: boolean;
  /** Customers waiting for the back-in-stock mail. */
  waiting: number;
};

const onSale = () =>
  and(eq(variants.isActive, true), eq(products.status, "active"));

const columns = {
  id: variants.id,
  productId: products.id,
  product: products.name,
  variant: variants.name,
  sku: variants.sku,
  stock: variants.stock,
  isActive: variants.isActive,
  status: products.status,
};

async function withWaiting(
  rows: Array<
    Omit<AdminStockRow, "selling" | "waiting"> & {
      isActive: boolean;
      status: string;
    }
  >,
): Promise<AdminStockRow[]> {
  const waiting =
    rows.length === 0
      ? []
      : await db
          .select({ id: stockSubscriptions.variantId, total: count() })
          .from(stockSubscriptions)
          .where(
            and(
              inArray(
                stockSubscriptions.variantId,
                rows.map((row) => row.id),
              ),
              isNull(stockSubscriptions.notifiedAt),
            ),
          )
          .groupBy(stockSubscriptions.variantId);
  return rows.map(({ isActive, status, ...row }) => ({
    ...row,
    selling: isActive && status === "active",
    waiting: waiting.find(({ id }) => id === row.id)?.total ?? 0,
  }));
}

export function listStock(
  filters: InventoryFilters,
  page: number,
): Promise<PageOf<AdminStockRow>> {
  const levels: Record<StockFilter, SQL> = {
    low: lte(variants.stock, LOW_STOCK_THRESHOLD),
    out: eq(variants.stock, 0),
    in: gt(variants.stock, LOW_STOCK_THRESHOLD),
  };
  const sale = onSale();
  const where = and(
    filters.q === ""
      ? undefined
      : or(
          like(variants.sku, containing(filters.q)),
          like(products.searchText, containing(normalize(filters.q))),
        ),
    filters.stock ? levels[filters.stock] : undefined,
    filters.selling === "yes" ? sale : undefined,
    filters.selling === "no" && sale ? not(sale) : undefined,
  );
  return pageOf(
    page,
    async () => {
      const [row] = await db
        .select({ total: count() })
        .from(variants)
        .innerJoin(products, eq(products.id, variants.productId))
        .where(where);
      return row?.total ?? 0;
    },
    async ({ limit, offset }) =>
      withWaiting(
        await db
          .select(columns)
          .from(variants)
          .innerJoin(products, eq(products.id, variants.productId))
          .where(where)
          .orderBy(
            ...(filters.stock === "low" ? [asc(variants.stock)] : []),
            asc(products.name),
            asc(products.id),
            asc(variants.sort),
            asc(variants.id),
          )
          .limit(limit)
          .offset(offset),
      ),
  );
}

export async function getStockRow(id: number): Promise<AdminStockRow | null> {
  const [row] = await withWaiting(
    await db
      .select(columns)
      .from(variants)
      .innerJoin(products, eq(products.id, variants.productId))
      .where(eq(variants.id, id)),
  );
  return row ?? null;
}

export type StockMovement = {
  id: number;
  delta: number;
  stockAfter: number;
  reason: InventoryReason;
  note: string | null;
  /** null = the system or a customer. */
  actor: string | null;
  /** The order or return behind it. */
  source: { code: string; href: string } | null;
  at: number;
};

export function listMovements(
  variantId: number,
  page: number,
): Promise<PageOf<StockMovement>> {
  const where = eq(inventoryMovements.variantId, variantId);
  return pageOf(
    page,
    () => db.$count(inventoryMovements, where),
    async ({ limit, offset }) => {
      const rows = await db
        .select({
          id: inventoryMovements.id,
          delta: inventoryMovements.delta,
          stockAfter: inventoryMovements.stockAfter,
          reason: inventoryMovements.reason,
          note: inventoryMovements.note,
          actor: users.fullName,
          orderCode: orders.code,
          returnCode: returnRequests.code,
          at: inventoryMovements.createdAt,
        })
        .from(inventoryMovements)
        .leftJoin(users, eq(users.id, inventoryMovements.actorId))
        .leftJoin(
          orders,
          and(
            eq(inventoryMovements.refType, "order"),
            eq(orders.id, inventoryMovements.refId),
          ),
        )
        .leftJoin(
          returnRequests,
          and(
            eq(inventoryMovements.refType, "return_request"),
            eq(returnRequests.id, inventoryMovements.refId),
          ),
        )
        .where(where)
        .orderBy(
          desc(inventoryMovements.createdAt),
          desc(inventoryMovements.id),
        )
        .limit(limit)
        .offset(offset);
      return rows.map(({ orderCode, returnCode, at, ...row }) => ({
        ...row,
        source: orderCode
          ? { code: orderCode, href: `/admin/orders/${orderCode}` }
          : returnCode
            ? { code: returnCode, href: `/admin/returns/${returnCode}` }
            : null,
        at: at.getTime(),
      }));
    },
  );
}
