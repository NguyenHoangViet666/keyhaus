import "server-only";

import { asc, eq, inArray } from "drizzle-orm";

import { audit, type AdminActor } from "@/lib/audit";
import { flashSaleItems, flashSales, orderItems } from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import {
  diffFields,
  prefixChanges,
  type AuditAction,
  type FieldChanges,
} from "@/lib/domain/audit";
import { flashItemProblems, windowsOverlap } from "@/lib/domain/flash-sale";
import { lockVariants, ORDER_TX } from "@/lib/orders/locks";
import type {
  FlashItemInput,
  FlashSaleInput,
} from "@/lib/validation/admin/marketing";

import { fieldRefusal, problemRefusal, Refusal } from "./refusal";

/**
 * Flash sales (PLAN 5.3, 6.1). A new one is switched off until it has
 * products; switching it on checks its window against the other sales and its
 * prices against the normal ones.
 *
 * Locks: the variants first, then every flash sale, then the lines, the order
 * of checkout. Price changes hold the variant too, so a normal price cannot
 * drop below a sale price in between.
 */

type Sale = typeof flashSales.$inferSelect;
type Item = typeof flashSaleItems.$inferSelect;
type Variant = Awaited<ReturnType<typeof lockVariants>>[number];

type Locked = {
  sale: Sale;
  others: Sale[];
  items: Item[];
  variants: Map<number, Variant>;
};

const itemsOf = (tx: Tx, saleId: number) =>
  tx
    .select()
    .from(flashSaleItems)
    .where(eq(flashSaleItems.flashSaleId, saleId))
    .orderBy(asc(flashSaleItems.id));

async function lockSale(
  tx: Tx,
  id: number,
  now: Date,
  extraVariants: number[] = [],
): Promise<Locked> {
  const ids = [
    ...new Set([
      ...(await itemsOf(tx, id)).map((item) => item.variantId),
      ...extraVariants,
    ]),
  ];
  const rows = ids.length > 0 ? await lockVariants(tx, ids) : [];
  // All of them: "no two active sales overlap" is about every row, and two
  // people may switch on two sales at the same moment.
  const sales = await tx
    .select()
    .from(flashSales)
    .orderBy(asc(flashSales.id))
    .for("update");
  const sale = sales.find((row) => row.id === id);
  if (!sale) throw new Refusal("Flash sale này không còn nữa.");
  if (sale.endsAt <= now) {
    throw new Refusal(
      "Flash sale đã kết thúc nên không sửa được. Tạo cái mới.",
    );
  }
  await tx
    .select({ id: flashSaleItems.id })
    .from(flashSaleItems)
    .where(eq(flashSaleItems.flashSaleId, id))
    .orderBy(asc(flashSaleItems.id))
    .for("update");
  const items = await itemsOf(tx, id);
  if (items.some((item) => !ids.includes(item.variantId))) {
    // Added between the first look and the lock.
    throw new Refusal(
      "Flash sale vừa có người sửa. Tải lại trang rồi thử lại.",
    );
  }
  return {
    sale,
    others: sales.filter((row) => row.id !== id),
    items,
    variants: new Map(rows.map((row) => [row.id, row])),
  };
}

const auditSale = (
  tx: Tx,
  actor: AdminActor,
  action: AuditAction,
  id: number,
  changes: FieldChanges,
  now: Date,
) =>
  audit(
    tx,
    actor,
    { action, entityType: "flash_sale", entityId: id, changes },
    now,
  );

function assertNoOverlap(
  window: { startsAt: Date; endsAt: Date },
  others: ReadonlyArray<Sale>,
): void {
  const epochs = (sale: { startsAt: Date; endsAt: Date }) => ({
    startsAt: sale.startsAt.getTime(),
    endsAt: sale.endsAt.getTime(),
  });
  const clash = others.find(
    (sale) => sale.isActive && windowsOverlap(epochs(window), epochs(sale)),
  );
  if (clash) {
    const message = `Trùng giờ với flash sale "${clash.name}"`;
    throw new Refusal(message, { startsAt: [message] });
  }
}

export type SavedSale = { id: number; created: boolean; productIds: number[] };

const productsOf = ({ variants: rows }: Pick<Locked, "variants">) => [
  ...new Set([...rows.values()].map((row) => row.productId)),
];

/** Name and window. */
export function saveFlashSale(
  actor: AdminActor,
  { id, ...fields }: FlashSaleInput,
  now: Date,
): Promise<SavedSale> {
  return withTransaction(async (tx) => {
    if (fields.endsAt <= now) {
      throw fieldRefusal("endsAt", "Lúc kết thúc đã qua rồi");
    }
    if (id === undefined) {
      const [inserted] = await tx
        .insert(flashSales)
        .values({ ...fields, isActive: false, createdAt: now, updatedAt: now })
        .$returningId();
      if (!inserted) throw new Error("flash sale insert returned no id");
      await auditSale(
        tx,
        actor,
        "flash_sale.create",
        inserted.id,
        diffFields(null, { ...fields, isActive: false }),
        now,
      );
      return { id: inserted.id, created: true, productIds: [] };
    }
    const locked = await lockSale(tx, id, now);
    const { sale } = locked;
    if (sale.isActive) assertNoOverlap(fields, locked.others);
    const changes = diffFields(
      { name: sale.name, startsAt: sale.startsAt, endsAt: sale.endsAt },
      fields,
    );
    if (Object.keys(changes).length > 0) {
      await tx
        .update(flashSales)
        .set({ ...fields, updatedAt: now })
        .where(eq(flashSales.id, id));
      await auditSale(tx, actor, "flash_sale.update", id, changes, now);
    }
    return { id, created: false, productIds: productsOf(locked) };
  }, ORDER_TX);
}

export function switchFlashSale(
  actor: AdminActor,
  { id, isActive }: { id: number; isActive: boolean },
  now: Date,
): Promise<{ name: string; productIds: number[] }> {
  return withTransaction(async (tx) => {
    const locked = await lockSale(tx, id, now);
    const { sale, items } = locked;
    if (isActive) {
      if (items.length === 0) {
        throw new Refusal("Thêm sản phẩm trước rồi mới bật được.");
      }
      assertNoOverlap(sale, locked.others);
      for (const item of items) {
        const variant = locked.variants.get(item.variantId);
        // The normal price may have changed while the sale was off.
        if (!variant || variant.price <= item.salePrice) {
          throw new Refusal(
            `${variant?.sku ?? "Một biến thể"} có giá flash sale không thấp hơn giá đang bán. Sửa lại rồi bật.`,
          );
        }
      }
    }
    if (sale.isActive !== isActive) {
      await tx
        .update(flashSales)
        .set({ isActive, updatedAt: now })
        .where(eq(flashSales.id, id));
      await auditSale(
        tx,
        actor,
        "flash_sale.update",
        id,
        diffFields({ isActive: sale.isActive }, { isActive }),
        now,
      );
    }
    return { name: sale.name, productIds: productsOf(locked) };
  }, ORDER_TX);
}

/** Adds a variant, or changes its price and units. */
export function saveFlashItem(
  actor: AdminActor,
  { flashSaleId, variantId, salePrice, quota }: FlashItemInput,
  now: Date,
): Promise<{ created: boolean; productIds: number[] }> {
  return withTransaction(async (tx) => {
    const locked = await lockSale(tx, flashSaleId, now, [variantId]);
    const variant = locked.variants.get(variantId);
    if (!variant) throw new Refusal("Biến thể này không còn nữa.");
    const before = locked.items.find((item) => item.variantId === variantId);
    const refusal = problemRefusal(
      flashItemProblems({
        price: variant.price,
        salePrice,
        quota,
        sold: before?.sold ?? 0,
      }),
    );
    if (refusal) throw refusal;
    const changes = diffFields(
      before ? { salePrice: before.salePrice, quota: before.quota } : null,
      { salePrice, quota },
    );
    if (Object.keys(changes).length > 0) {
      if (before) {
        await tx
          .update(flashSaleItems)
          .set({ salePrice, quota, updatedAt: now })
          .where(eq(flashSaleItems.id, before.id));
      } else {
        await tx.insert(flashSaleItems).values({
          flashSaleId,
          variantId,
          salePrice,
          quota,
          createdAt: now,
          updatedAt: now,
        });
      }
      await auditSale(
        tx,
        actor,
        "flash_sale.update",
        flashSaleId,
        prefixChanges(variant.sku, changes),
        now,
      );
    }
    return { created: !before, productIds: [variant.productId] };
  }, ORDER_TX);
}

/** Lines of orders point at the flash-sale line they were bought from. */
const bought = (tx: Tx, itemIds: number[]) =>
  itemIds.length === 0
    ? Promise.resolve(0)
    : tx.$count(orderItems, inArray(orderItems.flashSaleItemId, itemIds));

export function removeFlashItem(
  actor: AdminActor,
  { flashSaleId, variantId }: { flashSaleId: number; variantId: number },
  now: Date,
): Promise<{ productIds: number[] }> {
  return withTransaction(async (tx) => {
    const locked = await lockSale(tx, flashSaleId, now, [variantId]);
    const item = locked.items.find((row) => row.variantId === variantId);
    const variant = locked.variants.get(variantId);
    if (!item || !variant) {
      throw new Refusal("Sản phẩm này không còn trong flash sale.");
    }
    if ((await bought(tx, [item.id])) > 0) {
      throw new Refusal(
        `Đã có đơn mua giá này nên không bỏ ra được. Muốn dừng thì đặt số suất bằng ${Math.max(item.sold, 1)}.`,
      );
    }
    if (locked.sale.isActive && locked.items.length === 1) {
      throw new Refusal("Đây là sản phẩm cuối cùng. Tắt flash sale trước.");
    }
    await tx.delete(flashSaleItems).where(eq(flashSaleItems.id, item.id));
    await auditSale(
      tx,
      actor,
      "flash_sale.update",
      flashSaleId,
      prefixChanges(
        variant.sku,
        diffFields({ salePrice: item.salePrice, quota: item.quota }, null),
      ),
      now,
    );
    return { productIds: [variant.productId] };
  }, ORDER_TX);
}

export function deleteFlashSale(
  actor: AdminActor,
  id: number,
  now: Date,
): Promise<{ productIds: number[] }> {
  return withTransaction(async (tx) => {
    const locked = await lockSale(tx, id, now);
    const { sale, items } = locked;
    if (
      (await bought(
        tx,
        items.map((item) => item.id),
      )) > 0
    ) {
      throw new Refusal(
        "Đã có đơn mua trong flash sale này nên không xóa được. Tắt đi là đủ.",
      );
    }
    await tx.delete(flashSaleItems).where(eq(flashSaleItems.flashSaleId, id));
    await tx.delete(flashSales).where(eq(flashSales.id, id));
    await auditSale(
      tx,
      actor,
      "flash_sale.delete",
      id,
      diffFields(
        {
          name: sale.name,
          startsAt: sale.startsAt,
          endsAt: sale.endsAt,
          skus: [...locked.variants.values()].map((row) => row.sku),
        },
        null,
      ),
      now,
    );
    return { productIds: productsOf(locked) };
  }, ORDER_TX);
}
