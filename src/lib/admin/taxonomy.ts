import "server-only";

import { and, eq, ne } from "drizzle-orm";

import { audit, type AdminActor } from "@/lib/audit";
import { brands, categories, products } from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import { diffFields } from "@/lib/domain/audit";
import { ORDER_TX } from "@/lib/orders/locks";
import { findUpload } from "@/lib/uploads/images";

import { productsNamedAfter, refreshDerived } from "./product-derived";
import { fieldRefusal, refuseDuplicate, Refusal } from "./refusal";

/** Categories (two levels at most) and brands. */

export type CategoryWrite = {
  id?: number;
  name: string;
  slug: string;
  parentId: number | null;
  description: string;
  sort: number;
  isActive: boolean;
};

const SLUG_TAKEN = "Đường dẫn này đã được dùng";

async function lockCategory(tx: Tx, id: number) {
  const [row] = await tx
    .select()
    .from(categories)
    .where(eq(categories.id, id))
    .for("update");
  if (!row) throw new Refusal("Danh mục này không còn nữa.");
  return row;
}

const childrenOf = (tx: Tx, id: number) =>
  tx.$count(categories, eq(categories.parentId, id));

export function saveCategory(
  actor: AdminActor,
  { id, ...fields }: CategoryWrite,
  now: Date,
): Promise<{ created: boolean }> {
  const run = withTransaction(async (tx) => {
    // Every write of the tree waits here, so two people cannot build a third
    // level or a loop out of two changes that are fine on their own.
    await tx
      .select({ id: categories.id })
      .from(categories)
      .orderBy(categories.id)
      .for("update");
    const before = id === undefined ? null : await lockCategory(tx, id);
    const [taken] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.slug, fields.slug),
          id === undefined ? undefined : ne(categories.id, id),
        ),
      );
    if (taken) throw fieldRefusal("slug", SLUG_TAKEN);
    if (fields.parentId !== null) {
      const [parent] = await tx
        .select()
        .from(categories)
        .where(eq(categories.id, fields.parentId));
      if (!parent) {
        throw fieldRefusal("parentId", "Danh mục cha không còn nữa");
      }
      if (parent.id === id || parent.parentId !== null) {
        throw fieldRefusal("parentId", "Chọn một danh mục cấp một");
      }
      if (id !== undefined && (await childrenOf(tx, id)) > 0) {
        throw fieldRefusal(
          "parentId",
          "Danh mục này đang có danh mục con nên phải ở cấp một",
        );
      }
    }

    const changes = diffFields(
      before
        ? Object.fromEntries(
            Object.keys(fields).map((key) => [
              key,
              before[key as keyof typeof before],
            ]),
          )
        : null,
      fields,
    );
    let entityId: number;
    if (before) {
      entityId = before.id;
      if (Object.keys(changes).length === 0) return { created: false };
      await tx
        .update(categories)
        .set({ ...fields, updatedAt: now })
        .where(eq(categories.id, entityId));
      // The names of a category and of its parent are part of the search text.
      if ("name" in changes || "parent_id" in changes) {
        await refreshDerived(
          tx,
          await productsNamedAfter(tx, { categoryId: entityId }),
          now,
        );
      }
    } else {
      const [inserted] = await tx
        .insert(categories)
        .values(fields)
        .$returningId();
      if (!inserted) throw new Error("category insert returned no id");
      entityId = inserted.id;
    }
    await audit(
      tx,
      actor,
      {
        action: before ? "category.update" : "category.create",
        entityType: "category",
        entityId,
        changes,
      },
      now,
    );
    return { created: !before };
  }, ORDER_TX);
  return refuseDuplicate(run, `${SLUG_TAKEN}.`);
}

export function deleteCategory(
  actor: AdminActor,
  id: number,
  now: Date,
): Promise<void> {
  return withTransaction(async (tx) => {
    const row = await lockCategory(tx, id);
    if ((await childrenOf(tx, id)) > 0) {
      throw new Refusal(
        "Danh mục còn danh mục con. Chuyển hoặc xóa chúng trước.",
      );
    }
    const used = await tx.$count(products, eq(products.categoryId, id));
    if (used > 0) {
      throw new Refusal(
        `Danh mục còn ${used} sản phẩm nên không xóa được. Chuyển sản phẩm sang danh mục khác, hoặc ẩn danh mục.`,
      );
    }
    await tx.delete(categories).where(eq(categories.id, id));
    await audit(
      tx,
      actor,
      {
        action: "category.delete",
        entityType: "category",
        entityId: id,
        changes: diffFields({ name: row.name, slug: row.slug }, null),
      },
      now,
    );
  }, ORDER_TX);
}

export type BrandWrite = {
  id?: number;
  name: string;
  slug: string;
  description: string;
  logoUrl: string | null;
};

async function lockBrand(tx: Tx, id: number) {
  const [row] = await tx
    .select()
    .from(brands)
    .where(eq(brands.id, id))
    .for("update");
  if (!row) throw new Refusal("Thương hiệu này không còn nữa.");
  return row;
}

export async function saveBrand(
  actor: AdminActor,
  { id, ...fields }: BrandWrite,
  now: Date,
): Promise<{ created: boolean }> {
  const run = withTransaction(async (tx) => {
    const before = id === undefined ? null : await lockBrand(tx, id);
    await assertOwnImage("logoUrl", fields.logoUrl, before?.logoUrl ?? null);
    const [taken] = await tx
      .select({ id: brands.id })
      .from(brands)
      .where(
        and(
          eq(brands.slug, fields.slug),
          id === undefined ? undefined : ne(brands.id, id),
        ),
      );
    if (taken) throw fieldRefusal("slug", SLUG_TAKEN);

    const changes = diffFields(
      before
        ? Object.fromEntries(
            Object.keys(fields).map((key) => [
              key,
              before[key as keyof typeof before],
            ]),
          )
        : null,
      fields,
    );
    let entityId: number;
    if (before) {
      entityId = before.id;
      if (Object.keys(changes).length === 0) return { created: false };
      await tx
        .update(brands)
        .set({ ...fields, updatedAt: now })
        .where(eq(brands.id, entityId));
      if ("name" in changes) {
        await refreshDerived(
          tx,
          await productsNamedAfter(tx, { brandId: entityId }),
          now,
        );
      }
    } else {
      const [inserted] = await tx.insert(brands).values(fields).$returningId();
      if (!inserted) throw new Error("brand insert returned no id");
      entityId = inserted.id;
    }
    await audit(
      tx,
      actor,
      {
        action: before ? "brand.update" : "brand.create",
        entityType: "brand",
        entityId,
        changes,
      },
      now,
    );
    return { created: !before };
  }, ORDER_TX);
  return refuseDuplicate(run, `${SLUG_TAKEN}.`);
}

/** Pictures come from the upload folder, or stay what they were. */
export async function assertOwnImage(
  field: string,
  url: string | null,
  current: string | null,
): Promise<void> {
  if (url === null || url === current) return;
  if (!(await findUpload(url))) {
    throw fieldRefusal(field, "Không tìm thấy ảnh này. Tải lại ảnh.");
  }
}

export function deleteBrand(
  actor: AdminActor,
  id: number,
  now: Date,
): Promise<void> {
  return withTransaction(async (tx) => {
    const row = await lockBrand(tx, id);
    const used = await tx.$count(products, eq(products.brandId, id));
    if (used > 0) {
      throw new Refusal(
        `Thương hiệu còn ${used} sản phẩm nên không xóa được. Đổi thương hiệu của chúng trước.`,
      );
    }
    await tx.delete(brands).where(eq(brands.id, id));
    await audit(
      tx,
      actor,
      {
        action: "brand.delete",
        entityType: "brand",
        entityId: id,
        changes: diffFields({ name: row.name, slug: row.slug }, null),
      },
      now,
    );
  }, ORDER_TX);
}
