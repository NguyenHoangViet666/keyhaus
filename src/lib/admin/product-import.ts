import "server-only";

import { asc, inArray } from "drizzle-orm";
import Papa from "papaparse";

import type { AdminActor } from "@/lib/audit";
import { db } from "@/lib/db/client";
import { brands, categories, products, variants } from "@/lib/db/schema";
import { withTransaction, type DbOrTx } from "@/lib/db/tx";
import {
  IMPORT_COLUMNS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  missingColumns,
  planImport,
  type ImportColumn,
  type ImportContext,
  type ImportIssue,
  type ImportPlan,
  type ImportRecord,
  type PlannedProduct,
} from "@/lib/domain/product-import";
import { normalizeSku } from "@/lib/domain/product-rules";
import { lockVariants, ORDER_TX } from "@/lib/orders/locks";

import { flashPrices } from "./flash-prices";
import { auditProduct, DUPLICATE, writeProduct } from "./products";
import { refuseDuplicate, Refusal } from "./refusal";

/**
 * Product import from CSV (PLAN Phase 8). The preview and the import read the
 * same file with the same rules; the import starts over from the file, never
 * from what the preview said, and writes everything or nothing.
 */

export type ImportPreview = {
  rows: Array<{
    line: number;
    slug: string;
    sku: string;
    options: string;
    price: string;
    stock: string;
    /** null: the row has a problem. */
    effect: "new_product" | "new_variant" | "update" | null;
    problems: string[];
  }>;
  /** Rows with a problem. Nothing can be imported while there are any. */
  invalid: number;
  newProducts: number;
  updatedProducts: number;
};

export type ImportOutcome =
  | { ok: true; productIds: number[]; mailIds: number[]; rows: number }
  | { ok: false; preview: ImportPreview };

const isColumn = (name: string): name is ImportColumn =>
  (IMPORT_COLUMNS as ReadonlyArray<string>).includes(name);

/**
 * Excel writes semicolons where the comma is the decimal sign, as in Vietnam.
 * Only the header is looked at: cells are full of semicolons themselves.
 */
function delimiterOf(text: string): string {
  const [header = ""] = text.split(/\r?\n/, 1);
  const times = (sign: string) => header.split(sign).length;
  return [",", ";", "\t"].reduce((best, sign) =>
    times(sign) > times(best) ? sign : best,
  );
}

/** The rows of a CSV file. Refuses files that cannot be read reliably. */
export function readImportFile(bytes: Uint8Array): ImportRecord[] {
  if (bytes.length > IMPORT_MAX_BYTES) {
    throw new Refusal("File nặng quá 1 MB. Chia thành nhiều file nhỏ hơn.");
  }
  let text: string;
  try {
    // Also drops the byte order mark.
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Refusal(
      "File không phải CSV UTF-8. Trong Excel chọn lưu kiểu CSV UTF-8 rồi tải lại.",
    );
  }
  const { data, errors } = Papa.parse<string[]>(text, {
    header: false,
    delimiter: delimiterOf(text),
  });
  const broken = errors.find((error) => error.type === "Quotes");
  if (broken) {
    throw new Refusal(
      `Dòng ${(broken.row ?? 0) + 1}: dấu ngoặc kép chưa đóng đúng chỗ.`,
    );
  }
  const [head = [], ...body] = data;
  const header = head.map((name) => name.trim().toLowerCase());
  const missing = missingColumns(header);
  if (missing.length > 0) {
    throw new Refusal(
      `Thiếu cột ${missing.join(", ")} ở dòng đầu tiên. Tải file mẫu để xem đúng tên cột.`,
    );
  }
  const strange = header.find((name) => name !== "" && !isColumn(name));
  if (strange !== undefined) {
    throw new Refusal(
      `Không có cột tên "${strange.slice(0, 40)}". Tải file mẫu để xem đúng tên cột.`,
    );
  }
  const twice = header.find(
    (name, index) => name !== "" && header.indexOf(name) !== index,
  );
  if (twice !== undefined) throw new Refusal(`Cột ${twice} có hai lần.`);

  // Blank rows are skipped but counted: numbers match the spreadsheet.
  const records = body.flatMap((cells, index): ImportRecord[] =>
    cells.every((cell) => cell.trim() === "")
      ? []
      : [
          {
            line: index + 2,
            cells: Object.fromEntries(
              header.flatMap((name, column) =>
                isColumn(name) ? [[name, cells[column] ?? ""]] : [],
              ),
            ),
          },
        ],
  );
  if (records.length === 0)
    throw new Refusal("File chưa có dòng sản phẩm nào.");
  if (records.length > IMPORT_MAX_ROWS) {
    throw new Refusal(
      `File có ${records.length.toLocaleString("vi-VN")} dòng, tối đa ${IMPORT_MAX_ROWS.toLocaleString("vi-VN")}. Chia thành nhiều file.`,
    );
  }
  return records;
}

async function readContext(
  executor: DbOrTx,
  records: ReadonlyArray<ImportRecord>,
  now: Date,
): Promise<ImportContext> {
  const cells = (column: ImportColumn) => [
    ...new Set(records.map((record) => (record.cells[column] ?? "").trim())),
  ];
  const slugs = cells("product_slug");
  const skus = cells("sku").map(normalizeSku);
  const brandRows = await executor
    .select({ id: brands.id, slug: brands.slug, name: brands.name })
    .from(brands)
    .orderBy(asc(brands.id));
  const categoryRows = await executor
    .select({ id: categories.id, slug: categories.slug, name: categories.name })
    .from(categories)
    .orderBy(asc(categories.id));
  const productRows = await executor
    .select({
      id: products.id,
      slug: products.slug,
      status: products.status,
    })
    .from(products)
    .where(inArray(products.slug, slugs));
  const variantRows =
    productRows.length === 0
      ? []
      : await executor
          .select()
          .from(variants)
          .where(
            inArray(
              variants.productId,
              productRows.map((row) => row.id),
            ),
          )
          .orderBy(asc(variants.sort), asc(variants.id));
  const floors = await flashPrices(
    executor,
    variantRows.map((row) => row.id),
    now,
  );
  const owners = await executor
    .select({ sku: variants.sku, id: variants.productId })
    .from(variants)
    .where(inArray(variants.sku, skus));
  const ownerSlugs =
    owners.length === 0
      ? []
      : await executor
          .select({ id: products.id, slug: products.slug })
          .from(products)
          .where(
            inArray(
              products.id,
              owners.map((row) => row.id),
            ),
          );
  return {
    brands: brandRows,
    categories: categoryRows,
    products: productRows.map((row) => ({
      ...row,
      variants: variantRows
        .filter((variant) => variant.productId === row.id)
        .map((variant) => ({
          ...variant,
          flashPrice: floors.get(variant.id),
        })),
    })),
    skuOwners: new Map(
      owners.map((row) => [
        normalizeSku(row.sku),
        ownerSlugs.find((owner) => owner.id === row.id)?.slug ?? "",
      ]),
    ),
  };
}

const describe = ({ column, message }: ImportIssue): string =>
  column ? `${column}: ${message}` : message;

function toPreview(
  records: ReadonlyArray<ImportRecord>,
  { products: planned, issues }: ImportPlan,
): ImportPreview {
  const effects = new Map(
    planned.flatMap((product) =>
      product.variants.map(
        (variant) =>
          [
            variant.line,
            product.id === null
              ? ("new_product" as const)
              : variant.id === null
                ? ("new_variant" as const)
                : ("update" as const),
          ] as const,
      ),
    ),
  );
  const rows = records.map(({ line, cells }) => {
    const problems = issues
      .filter((issue) => issue.line === line)
      .map(describe);
    return {
      line,
      slug: cells.product_slug?.trim() ?? "",
      sku: cells.sku?.trim() ?? "",
      options: cells.options?.trim() ?? "",
      price: cells.price?.trim() ?? "",
      stock: cells.stock?.trim() ?? "",
      effect: problems.length > 0 ? null : (effects.get(line) ?? null),
      problems,
    };
  });
  return {
    rows,
    invalid: rows.filter((row) => row.problems.length > 0).length,
    newProducts: planned.filter((product) => product.id === null).length,
    updatedProducts: planned.filter((product) => product.id !== null).length,
  };
}

/** What the file would do. Writes nothing. */
export async function previewImport(
  bytes: Uint8Array,
  now: Date,
): Promise<ImportPreview> {
  const records = readImportFile(bytes);
  return toPreview(
    records,
    planImport(records, await readContext(db, records, now)),
  );
}

export function runImport(
  actor: AdminActor,
  bytes: Uint8Array,
  now: Date,
): Promise<ImportOutcome> {
  const records = readImportFile(bytes);
  const run = withTransaction(async (tx): Promise<ImportOutcome> => {
    // All locks at once and in the usual order, before anything is read:
    // variants by id, then products by id.
    const first = await readContext(tx, records, now);
    const variantIds = first.products.flatMap((product) =>
      product.variants.map((variant) => variant.id),
    );
    if (variantIds.length > 0) await lockVariants(tx, variantIds);
    if (first.products.length > 0) {
      await tx
        .select({ id: products.id })
        .from(products)
        .where(
          inArray(
            products.id,
            first.products.map((product) => product.id),
          ),
        )
        .orderBy(asc(products.id))
        .for("update");
    }

    const plan = planImport(records, await readContext(tx, records, now));
    if (plan.issues.length > 0) {
      return { ok: false, preview: toPreview(records, plan) };
    }
    const productIds: number[] = [];
    const mailIds: number[] = [];
    for (const planned of plan.products) {
      const saved = await writePlanned(tx, actor, planned, now);
      productIds.push(saved.id);
      mailIds.push(...saved.mailIds);
      if (Object.keys(saved.changes).length > 0) {
        await auditProduct(
          tx,
          actor,
          "product.import",
          saved.id,
          saved.changes,
          now,
        );
      }
    }
    return { ok: true, productIds, mailIds, rows: records.length };
  }, ORDER_TX);
  return refuseDuplicate(run, DUPLICATE);
}

/** `undefined` values would count as changes. */
const given = <T extends object>(fields: T): Partial<T> =>
  Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as Partial<T>;

async function writePlanned(
  tx: Parameters<typeof writeProduct>[0],
  actor: AdminActor,
  planned: PlannedProduct,
  now: Date,
) {
  try {
    return await writeProduct(
      tx,
      actor,
      {
        id: planned.id,
        fields: given({
          ...(planned.id === null ? { slug: planned.slug } : {}),
          name: planned.name,
          brandId: planned.brandId,
          categoryId: planned.categoryId,
          status: planned.status,
          shortDescription: planned.shortDescription,
          description: planned.description,
          specs: planned.specs,
        }),
        attributes: planned.attributes,
        variants: planned.variants,
        stockNote: "Nhập từ file CSV",
      },
      now,
    );
  } catch (error) {
    // Somebody changed the product after the rows were read.
    if (error instanceof Refusal) {
      const line = planned.variants[0]?.line ?? 0;
      throw new Refusal(`Dòng ${line}: ${error.message}`);
    }
    throw error;
  }
}
