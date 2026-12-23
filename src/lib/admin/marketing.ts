import "server-only";

import { and, eq, ne } from "drizzle-orm";

import { audit, type AdminActor } from "@/lib/audit";
import { banners, couponRedemptions, coupons, orders } from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import { diffFields } from "@/lib/domain/audit";
import { couponAmounts, couponProblems } from "@/lib/domain/coupon";
import { ORDER_TX } from "@/lib/orders/locks";
import type {
  BannerInput,
  CouponInput,
} from "@/lib/validation/admin/marketing";

import {
  fieldRefusal,
  problemRefusal,
  refuseDuplicate,
  Refusal,
} from "./refusal";
import { assertOwnImage } from "./taxonomy";

/** Coupons and banners (PLAN 5.3). */

/** Old values of the fields that are being written. */
const pick = <T extends object>(row: T, fields: object) =>
  Object.fromEntries(
    Object.keys(fields).map((key) => [key, row[key as keyof T]]),
  );

// Coupons ---------------------------------------------------------------------

const CODE_TAKEN = "Đã có mã này rồi";

async function lockCoupon(tx: Tx, id: number) {
  const [row] = await tx
    .select()
    .from(coupons)
    .where(eq(coupons.id, id))
    .for("update");
  if (!row) throw new Refusal("Coupon này không còn nữa.");
  return row;
}

/** Orders keep the code and the redemption of a coupon, also cancelled ones. */
const everUsed = async (tx: Tx, coupon: { id: number; code: string }) =>
  (await tx.$count(
    couponRedemptions,
    eq(couponRedemptions.couponId, coupon.id),
  )) +
    (await tx.$count(orders, eq(orders.couponCode, coupon.code))) >
  0;

export function saveCoupon(
  actor: AdminActor,
  { id, ...input }: CouponInput,
  now: Date,
): Promise<{ created: boolean }> {
  const run = withTransaction(async (tx) => {
    const before = id === undefined ? null : await lockCoupon(tx, id);
    const problems = couponProblems({
      ...input,
      startsAt: input.startsAt.getTime(),
      endsAt: input.endsAt.getTime(),
      usedCount: before?.usedCount ?? 0,
    });
    const refusal = problemRefusal(problems);
    if (refusal) throw refusal;
    const [taken] = await tx
      .select({ id: coupons.id })
      .from(coupons)
      .where(
        and(
          eq(coupons.code, input.code),
          id === undefined ? undefined : ne(coupons.id, id),
        ),
      );
    if (taken) throw fieldRefusal("code", CODE_TAKEN);
    if (before && before.code !== input.code && (await everUsed(tx, before))) {
      throw fieldRefusal(
        "code",
        "Đã có đơn dùng mã này nên không đổi tên được. Tạo mã mới",
      );
    }

    const fields = { ...input, ...couponAmounts(input) };
    const changes = diffFields(before ? pick(before, fields) : null, fields);
    if (Object.keys(changes).length === 0) return { created: false };
    let entityId = before?.id;
    if (entityId === undefined) {
      const [inserted] = await tx
        .insert(coupons)
        .values({ ...fields, createdAt: now, updatedAt: now })
        .$returningId();
      if (!inserted) throw new Error("coupon insert returned no id");
      entityId = inserted.id;
    } else {
      await tx
        .update(coupons)
        .set({ ...fields, updatedAt: now })
        .where(eq(coupons.id, entityId));
    }
    await audit(
      tx,
      actor,
      {
        action: before ? "coupon.update" : "coupon.create",
        entityType: "coupon",
        entityId,
        changes,
      },
      now,
    );
    return { created: !before };
  }, ORDER_TX);
  return refuseDuplicate(run, `${CODE_TAKEN}.`);
}

export function deleteCoupon(
  actor: AdminActor,
  id: number,
  now: Date,
): Promise<void> {
  return withTransaction(async (tx) => {
    const row = await lockCoupon(tx, id);
    if (await everUsed(tx, row)) {
      throw new Refusal("Đã có đơn dùng mã này nên không xóa được. Tắt mã đi.");
    }
    await tx.delete(coupons).where(eq(coupons.id, id));
    await audit(
      tx,
      actor,
      {
        action: "coupon.delete",
        entityType: "coupon",
        entityId: id,
        changes: diffFields(
          { code: row.code, type: row.type, value: row.value },
          null,
        ),
      },
      now,
    );
  }, ORDER_TX);
}

// Banners ---------------------------------------------------------------------

async function lockBanner(tx: Tx, id: number) {
  const [row] = await tx
    .select()
    .from(banners)
    .where(eq(banners.id, id))
    .for("update");
  if (!row) throw new Refusal("Banner này không còn nữa.");
  return row;
}

export function saveBanner(
  actor: AdminActor,
  { id, ...fields }: BannerInput,
  now: Date,
): Promise<{ created: boolean }> {
  return withTransaction(async (tx) => {
    const before = id === undefined ? null : await lockBanner(tx, id);
    await assertOwnImage("imageUrl", fields.imageUrl, before?.imageUrl ?? null);
    const changes = diffFields(before ? pick(before, fields) : null, fields);
    if (Object.keys(changes).length === 0) return { created: false };
    let entityId = before?.id;
    if (entityId === undefined) {
      const [inserted] = await tx
        .insert(banners)
        .values({ ...fields, createdAt: now, updatedAt: now })
        .$returningId();
      if (!inserted) throw new Error("banner insert returned no id");
      entityId = inserted.id;
    } else {
      await tx
        .update(banners)
        .set({ ...fields, updatedAt: now })
        .where(eq(banners.id, entityId));
    }
    await audit(
      tx,
      actor,
      {
        action: before ? "banner.update" : "banner.create",
        entityType: "banner",
        entityId,
        changes,
      },
      now,
    );
    return { created: !before };
  }, ORDER_TX);
}

export function deleteBanner(
  actor: AdminActor,
  id: number,
  now: Date,
): Promise<void> {
  return withTransaction(async (tx) => {
    const row = await lockBanner(tx, id);
    await tx.delete(banners).where(eq(banners.id, id));
    await audit(
      tx,
      actor,
      {
        action: "banner.delete",
        entityType: "banner",
        entityId: id,
        changes: diffFields(
          {
            title: row.title,
            placement: row.placement,
            linkUrl: row.linkUrl,
            imageUrl: row.imageUrl,
          },
          null,
        ),
      },
      now,
    );
  }, ORDER_TX);
}
