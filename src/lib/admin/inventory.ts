import "server-only";

import { eq } from "drizzle-orm";

import { audit, type AdminActor } from "@/lib/audit";
import { variants } from "@/lib/db/schema";
import { withTransaction } from "@/lib/db/tx";
import { PRODUCT_LIMITS } from "@/lib/domain/product-rules";
import { changeStock } from "@/lib/inventory/movements";
import type { OrderEffects } from "@/lib/orders/effects";
import { ORDER_TX } from "@/lib/orders/locks";
import type { AdjustStockInput } from "@/lib/validation/admin/inventory";

import { fieldRefusal, Refusal } from "./refusal";

/**
 * Stock taken in or corrected by hand (PLAN 6.7). The form sends the change,
 * not the new number: orders keep coming in while it is open.
 */
export function adjustStock(
  actor: AdminActor,
  { variantId, delta, reason, note }: AdjustStockInput,
  now: Date,
): Promise<OrderEffects & { sku: string; stock: number }> {
  return withTransaction(async (tx) => {
    const [variant] = await tx
      .select({ sku: variants.sku })
      .from(variants)
      .where(eq(variants.id, variantId));
    if (!variant) throw new Refusal("Biến thể này không còn nữa.");
    const result = await changeStock(
      tx,
      [{ variantId, delta }],
      { reason, note, actorId: actor.id },
      now,
    );
    if (!result.ok) {
      throw fieldRefusal(
        "delta",
        `Kho chỉ còn ${result.stock}, không trừ được ${Math.abs(delta)}`,
      );
    }
    const [change] = result.changes;
    if (!change) throw new Error("no stock change came back");
    if (change.after > PRODUCT_LIMITS.stock) {
      throw fieldRefusal(
        "delta",
        `Tồn kho tối đa ${PRODUCT_LIMITS.stock.toLocaleString("vi-VN")}`,
      );
    }
    await audit(
      tx,
      actor,
      {
        action: "inventory.adjust",
        entityType: "variant",
        entityId: variantId,
        changes: {
          stock: [change.before, change.after],
          reason: [null, reason],
          ...(note ? { note: [null, note] } : {}),
        },
      },
      now,
    );
    return {
      sku: variant.sku,
      stock: change.after,
      productIds: result.productIds,
      mailIds: result.mailIds,
    };
  }, ORDER_TX);
}
