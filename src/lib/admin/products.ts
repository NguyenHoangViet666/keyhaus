import "server-only";

import {
  and,
  asc,
  count,
  eq,
  gt,
  inArray,
  ne,
  notInArray,
  sql,
} from "drizzle-orm";

import { audit, type AdminActor } from "@/lib/audit";
import {
  brands,
  categories,
  flashSaleItems,
  inventoryMovements,
  orderItems,
  productAttributes,
  productImages,
  productQuestions,
  products,
  reviews,
  variants,
  type ProductSpec,
  type VariantOptions,
} from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import {
  diffFields,
  prefixChanges,
  type AuditAction,
  type FieldChanges,
} from "@/lib/domain/audit";
import type { ProductAttributeKey, ProductStatus } from "@/lib/domain/enums";
import { priceUnderFlashSale } from "@/lib/domain/flash-sale";
import { PRODUCT_STATUS_LABELS } from "@/lib/domain/product-rules";
import { normalize } from "@/lib/domain/text";
import { optionNamesKey, optionsKey } from "@/lib/domain/variant-matrix";
import { queueBackInStockMails } from "@/lib/inventory/back-in-stock";
import { changeStock } from "@/lib/inventory/movements";
import { lockVariants, ORDER_TX } from "@/lib/orders/locks";

import { flashPrices } from "./flash-prices";
import { refreshDerived } from "./product-derived";
import { fieldRefusal, refuseDuplicate, Refusal } from "./refusal";

/**
 * Writes products (PLAN Phase 8), for the form and for the CSV import.
 *
 * Locks: the variants, lowest id first, then the product. Checkout holds
 * variants when it inserts order lines, which share-locks the product row,
 * so the other way round would deadlock.
 */

export type ProductFields = {
  slug: string;
  name: string;
  brandId: number;
  categoryId: number;
  shortDescription: string;
  description: string;
  specs: ProductSpec[];
  status: ProductStatus;
  seoTitle: string | null;
  seoDescription: string | null;
};

export type VariantWrite = {
  id: number | null;
  sku: string;
  price: number;
  /** `undefined` leaves a field of an existing variant as it is. */
  name?: string;
  options?: VariantOptions;
  compareAtPrice?: number | null;
  weightG?: number;
  isActive?: boolean;
  /** Units on hand. For an existing variant the difference is booked. */
  stock?: number;
  /** Position in `images`; null = none. */
  imageIndex?: number | null;
};

export type ImageWrite = {
  id: number | null;
  url: string;
  width: number;
  height: number;
  alt: string;
};

export type ProductWrite = {
  id: number | null;
  fields: Partial<ProductFields>;
  attributes?: ReadonlyArray<{ key: ProductAttributeKey; value: string }>;
  /** The whole gallery in its new order. */
  images?: ReadonlyArray<ImageWrite>;
  variants: ReadonlyArray<VariantWrite>;
  /** Only variants that nobody has bought. */
  removedVariantIds?: ReadonlyArray<number>;
  /** The list above is complete and in display order. */
  sortVariants?: boolean;
  /** Written in the stock ledger. */
  stockNote?: string;
};

export type ProductSaved = {
  id: number;
  created: boolean;
  /** Before/after for the audit log; empty when nothing changed. */
  changes: FieldChanges;
  mailIds: number[];
};

/** Saves one product inside a transaction (READ COMMITTED). */
export async function writeProduct(
  tx: Tx,
  actor: AdminActor,
  write: ProductWrite,
  now: Date,
): Promise<ProductSaved> {
  const before = write.id === null ? null : await lockProduct(tx, write.id);
  const removed = new Set(write.removedVariantIds ?? []);
  await assertFields(tx, write, before);
  await assertVariants(tx, write, before, removed);
  await assertFlashPrices(tx, write, before, now);

  const changes: FieldChanges = {};
  const { fields } = write;
  let productId: number;
  if (before) {
    productId = before.product.id;
    const changed = diffFields(pick(before.product, fields), fields);
    if (Object.keys(changed).length > 0) {
      Object.assign(changes, changed);
      await tx
        .update(products)
        .set({
          ...fields,
          ...(fields.status === "active" && !before.product.publishedAt
            ? { publishedAt: now }
            : {}),
          updatedAt: now,
        })
        .where(eq(products.id, productId));
    }
  } else {
    const row = newProduct(fields, now);
    const [inserted] = await tx.insert(products).values(row).$returningId();
    if (!inserted) throw new Error("product insert returned no id");
    productId = inserted.id;
    Object.assign(
      changes,
      diffFields(null, {
        ...fields,
        status: row.status,
      }),
    );
  }

  if (write.attributes) {
    Object.assign(
      changes,
      await writeAttributes(tx, productId, write.attributes),
    );
  }
  let imageIds: number[] | null = null;
  if (write.images) {
    const gallery = await writeImages(tx, productId, write.images, now);
    imageIds = gallery.ids;
    Object.assign(changes, gallery.changes);
  }
  const stock = await writeVariants(
    tx,
    actor,
    { productId, write, before, removed, imageIds },
    now,
  );
  Object.assign(changes, stock.changes);
  await refreshDerived(tx, [productId], now);
  // Stock that came in while the product or a variant was off the shelf told
  // nobody, so whoever still waits hears of it now that it is for sale.
  const inStock = await tx
    .select({ id: variants.id })
    .from(variants)
    .where(and(eq(variants.productId, productId), gt(variants.stock, 0)));
  const mailIds = await queueBackInStockMails(
    tx,
    inStock.map((row) => row.id),
    now,
  );

  return {
    id: productId,
    created: before === null,
    changes,
    mailIds: [...stock.mailIds, ...mailIds],
  };
}

export type SaveResult = {
  id: number;
  created: boolean;
  changed: boolean;
  mailIds: number[];
};

/** The product form. */
export function saveProduct(
  actor: AdminActor,
  write: ProductWrite,
  now: Date,
): Promise<SaveResult> {
  const run = withTransaction(async (tx) => {
    const saved = await writeProduct(tx, actor, write, now);
    const changed = Object.keys(saved.changes).length > 0;
    if (changed) {
      await auditProduct(
        tx,
        actor,
        saved.created ? "product.create" : "product.update",
        saved.id,
        saved.changes,
        now,
      );
    }
    return {
      id: saved.id,
      created: saved.created,
      changed,
      mailIds: saved.mailIds,
    };
  }, ORDER_TX);
  return refuseDuplicate(run, DUPLICATE);
}

export const DUPLICATE =
  "Đường dẫn hoặc SKU vừa có người khác dùng. Đổi rồi lưu lại.";

export const auditProduct = (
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
    { action, entityType: "product", entityId: id, changes },
    now,
  );

/** Takes a product off the shelf, or puts it back. Returns mails to deliver. */
export function setProductStatus(
  actor: AdminActor,
  input: { id: number; status: ProductStatus },
  now: Date,
): Promise<number[]> {
  return withTransaction(async (tx) => {
    const saved = await writeProduct(
      tx,
      actor,
      { id: input.id, fields: { status: input.status }, variants: [] },
      now,
    );
    if (Object.keys(saved.changes).length > 0) {
      await auditProduct(
        tx,
        actor,
        "product.status_change",
        saved.id,
        saved.changes,
        now,
      );
    }
    return saved.mailIds;
  }, ORDER_TX);
}

const KEEP_IT = "Chuyển sang Ngừng bán để ẩn khỏi cửa hàng.";

/** Removes a product that has left no trace anywhere else. */
export function deleteProduct(
  actor: AdminActor,
  id: number,
  now: Date,
): Promise<{ slug: string }> {
  return withTransaction(async (tx) => {
    const { product, variants: rows } = await lockProduct(tx, id);
    const used = await usedVariants(
      tx,
      rows.map((row) => row.id),
    );
    if (used.ordered.size > 0) {
      throw new Refusal(
        `Sản phẩm đã có trong đơn hàng nên không xóa được. ${KEEP_IT}`,
      );
    }
    if (used.inFlashSale.size > 0) {
      throw new Refusal(`Sản phẩm đang nằm trong flash sale. ${KEEP_IT}`);
    }
    const [talk] = await tx
      .select({ total: count() })
      .from(productQuestions)
      .where(eq(productQuestions.productId, id));
    const [rated] = await tx
      .select({ total: count() })
      .from(reviews)
      .where(eq(reviews.productId, id));
    if ((talk?.total ?? 0) + (rated?.total ?? 0) > 0) {
      throw new Refusal(
        `Sản phẩm đã có câu hỏi hoặc đánh giá của khách. ${KEEP_IT}`,
      );
    }
    await deleteVariants(
      tx,
      rows.map((row) => row.id),
    );
    // Images, attributes and wishlist entries go with it (cascade).
    await tx.delete(products).where(eq(products.id, id));
    await auditProduct(
      tx,
      actor,
      "product.delete",
      id,
      diffFields(
        {
          slug: product.slug,
          name: product.name,
          status: product.status,
          skus: rows.map((row) => row.sku),
        },
        null,
      ),
      now,
    );
    return { slug: product.slug };
  }, ORDER_TX);
}

// Reading and checking --------------------------------------------------------

type ProductRow = typeof products.$inferSelect;
type VariantRow = typeof variants.$inferSelect;
type Current = { product: ProductRow; variants: VariantRow[] };

async function lockProduct(tx: Tx, id: number): Promise<Current> {
  const ids = await tx
    .select({ id: variants.id })
    .from(variants)
    .where(eq(variants.productId, id));
  if (ids.length > 0) {
    await lockVariants(
      tx,
      ids.map((row) => row.id),
    );
  }
  const [product] = await tx
    .select()
    .from(products)
    .where(eq(products.id, id))
    .for("update");
  if (!product) throw new Refusal("Sản phẩm này không còn nữa.");
  // Read again: somebody else may have added a variant while we waited.
  const rows = await tx
    .select()
    .from(variants)
    .where(eq(variants.productId, id))
    .orderBy(asc(variants.sort), asc(variants.id));
  return { product, variants: rows };
}

/** Old values of the fields that are being written. */
const pick = (row: ProductRow, fields: Partial<ProductFields>) =>
  Object.fromEntries(
    Object.keys(fields).map((key) => [key, row[key as keyof ProductFields]]),
  );

function newProduct(
  fields: Partial<ProductFields>,
  now: Date,
): typeof products.$inferInsert & { status: ProductStatus } {
  const { slug, name, brandId, categoryId } = fields;
  if (!slug || !name || !brandId || !categoryId) {
    throw new Refusal(
      "Sản phẩm mới cần có tên, đường dẫn, thương hiệu và danh mục.",
    );
  }
  const status = fields.status ?? "draft";
  return {
    description: "",
    ...fields,
    slug,
    name,
    brandId,
    categoryId,
    status,
    searchText: "",
    publishedAt: status === "active" ? now : null,
    createdAt: now,
    updatedAt: now,
  };
}

async function assertFields(
  tx: Tx,
  { fields }: ProductWrite,
  before: Current | null,
): Promise<void> {
  if (fields.slug !== undefined) {
    const [taken] = await tx
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          eq(products.slug, fields.slug),
          before ? ne(products.id, before.product.id) : undefined,
        ),
      );
    if (taken) {
      throw fieldRefusal("slug", "Đường dẫn này đã có sản phẩm khác dùng");
    }
  }
  if (fields.brandId !== undefined) {
    const [brand] = await tx
      .select({ id: brands.id })
      .from(brands)
      .where(eq(brands.id, fields.brandId));
    if (!brand) throw fieldRefusal("brandId", "Thương hiệu này không còn nữa");
  }
  if (fields.categoryId !== undefined) {
    const [category] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, fields.categoryId));
    if (!category) {
      throw fieldRefusal("categoryId", "Danh mục này không còn nữa");
    }
  }
}

/** Only for prices that change, so that other edits always go through. */
async function assertFlashPrices(
  tx: Tx,
  write: ProductWrite,
  before: Current | null,
  now: Date,
): Promise<void> {
  if (!before) return;
  const old = new Map(before.variants.map((row) => [row.id, row.price]));
  const floors = await flashPrices(tx, [...old.keys()], now);
  for (const [index, { id, price }] of write.variants.entries()) {
    if (id === null || old.get(id) === price) continue;
    const problem = priceUnderFlashSale(price, floors.get(id));
    if (problem) throw fieldRefusal(`variants.${index}.price`, problem);
  }
}

async function assertVariants(
  tx: Tx,
  write: ProductWrite,
  before: Current | null,
  removed: ReadonlySet<number>,
): Promise<void> {
  const current = before?.variants ?? [];
  const byId = new Map(current.map((row) => [row.id, row]));
  const listed = new Map<number, number>();
  write.variants.forEach((variant, index) => {
    if (variant.id === null) return;
    if (!byId.has(variant.id) || removed.has(variant.id)) {
      throw new Refusal(
        `Biến thể ${variant.sku} không còn trong sản phẩm này. Tải lại trang rồi sửa tiếp.`,
      );
    }
    if (listed.has(variant.id)) {
      throw new Refusal(`Biến thể ${variant.sku} bị gửi lên hai lần.`);
    }
    listed.set(variant.id, index);
  });

  // The product as it will be: untouched variants, then the written ones.
  const after = [
    ...current
      .filter((row) => !removed.has(row.id) && !listed.has(row.id))
      .map((row) => ({
        index: null,
        sku: row.sku,
        options: row.options,
        isActive: row.isActive,
        price: row.price,
        compareAtPrice: row.compareAtPrice,
      })),
    ...write.variants.map((variant, index) => {
      const old = variant.id === null ? undefined : byId.get(variant.id);
      return {
        index,
        sku: variant.sku,
        options: variant.options ?? old?.options ?? {},
        isActive: variant.isActive ?? old?.isActive ?? true,
        price: variant.price,
        compareAtPrice:
          variant.compareAtPrice === undefined
            ? (old?.compareAtPrice ?? null)
            : variant.compareAtPrice,
      };
    }),
  ];
  const at = (index: number | null, field: string) =>
    index === null ? "variants" : `variants.${index}.${field}`;

  const skus = new Map<string, number>();
  const combinations = new Set<string>();
  let names: string | null = null;
  for (const variant of after) {
    const { index, sku } = variant;
    if (skus.has(sku)) {
      throw fieldRefusal(at(index, "sku"), `SKU ${sku} bị trùng`);
    }
    skus.set(sku, index ?? -1);
    const key = optionsKey(variant.options);
    if (combinations.has(key)) {
      throw fieldRefusal(
        at(index, "options"),
        `${sku} trùng tổ hợp tùy chọn với biến thể khác`,
      );
    }
    combinations.add(key);
    names ??= optionNamesKey(variant.options);
    if (optionNamesKey(variant.options) !== names) {
      throw fieldRefusal(
        at(index, "options"),
        `${sku} phải có cùng tên tùy chọn với các biến thể khác`,
      );
    }
    if (
      variant.compareAtPrice !== null &&
      variant.compareAtPrice <= variant.price
    ) {
      throw fieldRefusal(
        at(index, "compareAtPrice"),
        "Giá gạch ngang phải cao hơn giá bán",
      );
    }
  }

  if (write.variants.length > 0) {
    const ids = write.variants.flatMap((variant) => variant.id ?? []);
    const taken = await tx
      .select({ sku: variants.sku })
      .from(variants)
      .where(
        and(
          inArray(
            variants.sku,
            write.variants.map((variant) => variant.sku),
          ),
          ids.length > 0 ? notInArray(variants.id, ids) : undefined,
          removed.size > 0 ? notInArray(variants.id, [...removed]) : undefined,
        ),
      );
    if (taken[0]) {
      const { sku } = taken[0];
      const index = write.variants.findIndex(
        (variant) => variant.sku.toUpperCase() === sku.toUpperCase(),
      );
      throw fieldRefusal(
        at(index === -1 ? null : index, "sku"),
        `SKU ${sku} đã có ở biến thể khác`,
      );
    }
  }

  const status = write.fields.status ?? before?.product.status ?? "draft";
  if (status === "active" && !after.some((variant) => variant.isActive)) {
    throw fieldRefusal(
      "status",
      `Sản phẩm "${PRODUCT_STATUS_LABELS.active}" cần ít nhất một biến thể đang bán`,
    );
  }
}

/** Which of the variants order lines or flash sales refer to. */
async function usedVariants(tx: Tx, ids: ReadonlyArray<number>) {
  if (ids.length === 0) {
    return { ordered: new Set<number>(), inFlashSale: new Set<number>() };
  }
  const ordered = await tx
    .selectDistinct({ id: orderItems.variantId })
    .from(orderItems)
    .where(inArray(orderItems.variantId, [...ids]));
  const onSale = await tx
    .selectDistinct({ id: flashSaleItems.variantId })
    .from(flashSaleItems)
    .where(inArray(flashSaleItems.variantId, [...ids]));
  return {
    ordered: new Set(ordered.map((row) => row.id)),
    inFlashSale: new Set(onSale.map((row) => row.id)),
  };
}

// Writing ---------------------------------------------------------------------

/** The ledger of a variant that never existed for a customer goes with it. */
async function deleteVariants(
  tx: Tx,
  ids: ReadonlyArray<number>,
): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .delete(inventoryMovements)
    .where(inArray(inventoryMovements.variantId, [...ids]));
  await tx.delete(variants).where(inArray(variants.id, [...ids]));
}

async function writeAttributes(
  tx: Tx,
  productId: number,
  wanted: NonNullable<ProductWrite["attributes"]>,
): Promise<FieldChanges> {
  // The unique index ignores case and accents: "nhôm" is "Nhôm".
  const attributes = [
    ...new Map(
      wanted
        .toReversed()
        .map((item) => [`${item.key}=${normalize(item.value)}`, item]),
    ).values(),
  ].toReversed();
  const rows = await tx
    .select()
    .from(productAttributes)
    .where(eq(productAttributes.productId, productId))
    .orderBy(asc(productAttributes.id));
  const asList = (list: ReadonlyArray<{ key: string; value: string }>) =>
    list.map(({ key, value }) => `${key}=${value}`).sort();
  const before = asList(
    rows.map((row) => ({ key: row.attrKey, value: row.attrValue })),
  );
  const after = asList(attributes);
  const changes = diffFields({ attributes: before }, { attributes: after });
  if (Object.keys(changes).length === 0) return {};
  await tx
    .delete(productAttributes)
    .where(eq(productAttributes.productId, productId));
  if (attributes.length > 0) {
    await tx.insert(productAttributes).values(
      attributes.map(({ key, value }) => ({
        productId,
        attrKey: key,
        attrValue: value,
      })),
    );
  }
  return changes;
}

async function writeImages(
  tx: Tx,
  productId: number,
  images: ReadonlyArray<ImageWrite>,
  now: Date,
): Promise<{ ids: number[]; changes: FieldChanges }> {
  const rows = await tx
    .select()
    .from(productImages)
    .where(eq(productImages.productId, productId))
    .orderBy(asc(productImages.sort), asc(productImages.id));
  const known = new Map(rows.map((row) => [row.id, row]));
  const kept = new Set(images.flatMap((image) => image.id ?? []));
  const gone = rows.filter((row) => !kept.has(row.id)).map((row) => row.id);
  if (gone.length > 0) {
    // Variants that used it fall back to the first photo (set null).
    await tx.delete(productImages).where(inArray(productImages.id, gone));
  }

  const ids: number[] = [];
  const after: Array<{ url: string; alt: string }> = [];
  for (const [sort, image] of images.entries()) {
    const old = image.id === null ? undefined : known.get(image.id);
    if (image.id !== null && !old) {
      throw new Refusal(
        "Một ảnh vừa bị người khác xóa. Tải lại trang rồi sửa tiếp.",
      );
    }
    if (old) {
      ids.push(old.id);
      after.push({ url: old.url, alt: image.alt });
      if (old.sort !== sort || old.alt !== image.alt) {
        await tx
          .update(productImages)
          .set({ sort, alt: image.alt, updatedAt: now })
          .where(eq(productImages.id, old.id));
      }
      continue;
    }
    const { url, width, height, alt } = image;
    const [inserted] = await tx
      .insert(productImages)
      .values({ productId, url, width, height, alt, sort })
      .$returningId();
    if (!inserted) throw new Error("image insert returned no id");
    ids.push(inserted.id);
    after.push({ url, alt });
  }
  return {
    ids,
    changes: diffFields(
      { images: rows.map(({ url, alt }) => ({ url, alt })) },
      { images: after },
    ),
  };
}

const traced = (variant: {
  sku: string;
  name: string;
  options: VariantOptions;
  price: number;
  compareAtPrice: number | null;
  weightG: number;
  isActive: boolean;
}) => ({
  sku: variant.sku,
  name: variant.name,
  options: variant.options,
  price: variant.price,
  compareAtPrice: variant.compareAtPrice,
  weightG: variant.weightG,
  isActive: variant.isActive,
});

async function writeVariants(
  tx: Tx,
  actor: AdminActor,
  {
    productId,
    write,
    before,
    removed,
    imageIds,
  }: {
    productId: number;
    write: ProductWrite;
    before: Current | null;
    removed: ReadonlySet<number>;
    imageIds: ReadonlyArray<number> | null;
  },
  now: Date,
): Promise<{ changes: FieldChanges; mailIds: number[] }> {
  const current = before?.variants ?? [];
  const byId = new Map(current.map((row) => [row.id, row]));
  const changes: FieldChanges = {};
  const mailIds: number[] = [];

  const doomed = current.filter((row) => removed.has(row.id));
  if (doomed.length > 0) {
    const used = await usedVariants(
      tx,
      doomed.map((row) => row.id),
    );
    for (const row of doomed) {
      if (used.ordered.has(row.id)) {
        throw new Refusal(
          `${row.sku} đã có trong đơn hàng nên không xóa được. Bỏ dấu Đang bán để ngừng bán.`,
        );
      }
      if (used.inFlashSale.has(row.id)) {
        throw new Refusal(
          `${row.sku} đang nằm trong flash sale. Bỏ nó khỏi flash sale trước.`,
        );
      }
      changes[row.sku] = [{ name: row.name, price: row.price }, null];
    }
    await deleteVariants(
      tx,
      doomed.map((row) => row.id),
    );
  }

  // Two variants may trade SKUs, which the unique index refuses halfway.
  const renamed = write.variants.flatMap((variant) => {
    const old = variant.id === null ? undefined : byId.get(variant.id);
    return old && old.sku !== variant.sku ? [old.id] : [];
  });
  if (renamed.length > 1) {
    await tx
      .update(variants)
      .set({ sku: sql`CONCAT('~', ${variants.id})` })
      .where(inArray(variants.id, renamed));
  }

  if (write.sortVariants) {
    const wanted = write.variants.flatMap((variant) => variant.id ?? []);
    Object.assign(
      changes,
      diffFields(
        {
          variantOrder: current
            .filter((row) => !removed.has(row.id))
            .map((row) => row.sku),
        },
        { variantOrder: wanted.map((id) => byId.get(id)?.sku) },
      ),
    );
  }

  const lastSort = Math.max(-1, ...current.map((row) => row.sort));
  let added = 0;
  const counted: Array<{ variantId: number; sku: string; delta: number }> = [];
  for (const [index, variant] of write.variants.entries()) {
    const imageId =
      variant.imageIndex === undefined || !imageIds
        ? undefined
        : variant.imageIndex === null
          ? null
          : (imageIds[variant.imageIndex] ?? null);
    const old = variant.id === null ? undefined : byId.get(variant.id);

    if (old) {
      const next = {
        sku: variant.sku,
        name: variant.name ?? old.name,
        options: variant.options ?? old.options,
        price: variant.price,
        compareAtPrice:
          variant.compareAtPrice === undefined
            ? old.compareAtPrice
            : variant.compareAtPrice,
        weightG: variant.weightG ?? old.weightG,
        isActive: variant.isActive ?? old.isActive,
      };
      const changed = diffFields(
        { ...traced(old), imageId: old.imageId },
        { ...next, imageId: imageId === undefined ? old.imageId : imageId },
      );
      Object.assign(changes, prefixChanges(old.sku, changed));
      const sort = write.sortVariants ? index : old.sort;
      if (
        Object.keys(changed).length > 0 ||
        sort !== old.sort ||
        renamed.length > 1
      ) {
        await tx
          .update(variants)
          .set({ ...next, sort, imageId, updatedAt: now })
          .where(eq(variants.id, old.id));
      }
      if (variant.stock !== undefined && variant.stock !== old.stock) {
        counted.push({
          variantId: old.id,
          sku: variant.sku,
          delta: variant.stock - old.stock,
        });
        changes[`${old.sku}.stock`] = [old.stock, variant.stock];
      }
      continue;
    }

    if (!variant.name || !variant.weightG) {
      throw new Refusal(
        `Biến thể mới ${variant.sku} thiếu tên hoặc khối lượng.`,
      );
    }
    const stock = variant.stock ?? 0;
    added += 1;
    const row = {
      sku: variant.sku,
      name: variant.name,
      options: variant.options ?? {},
      price: variant.price,
      compareAtPrice: variant.compareAtPrice ?? null,
      weightG: variant.weightG,
      isActive: variant.isActive ?? true,
    };
    const [inserted] = await tx
      .insert(variants)
      .values({
        ...row,
        productId,
        stock,
        imageId: imageId ?? null,
        sort: write.sortVariants ? index : lastSort + added,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();
    if (!inserted) throw new Error("variant insert returned no id");
    if (stock > 0) {
      await tx.insert(inventoryMovements).values({
        variantId: inserted.id,
        delta: stock,
        reason: "initial",
        note: write.stockNote ?? "Tồn ban đầu",
        actorId: actor.id,
        stockAfter: stock,
        createdAt: now,
      });
    }
    changes[variant.sku] = [
      null,
      { name: row.name, price: row.price, stock, weight_g: row.weightG },
    ];
  }

  if (counted.length > 0) {
    const booked = await changeStock(
      tx,
      counted.map(({ variantId, delta }) => ({ variantId, delta })),
      {
        reason: "adjustment",
        note: write.stockNote ?? null,
        actorId: actor.id,
      },
      now,
    );
    // The new count is never negative and the rows are locked.
    if (!booked.ok) throw new Error("stock count went below zero");
    mailIds.push(...booked.mailIds);
  }
  return { changes, mailIds };
}
