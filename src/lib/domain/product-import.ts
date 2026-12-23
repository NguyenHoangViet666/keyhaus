import {
  PRODUCT_ATTRIBUTE_KEYS,
  type ProductAttributeKey,
  type ProductStatus,
} from "./enums";
import { priceUnderFlashSale } from "./flash-sale";
import {
  normalizeSku,
  PRODUCT_LIMITS as LIMITS,
  PRODUCT_STATUS_LABELS,
  SINGLE_VARIANT_NAME,
  SKU_PATTERN,
  SLUG_PATTERN,
} from "./product-rules";
import { normalize } from "./text";
import {
  MAX_OPTION_GROUPS,
  MAX_VARIANTS,
  optionNamesKey,
  optionsKey,
  variantName,
} from "./variant-matrix";

/**
 * Product import (PLAN Phase 8): one CSV row per variant, rows of one product
 * share `product_slug`. Pure: takes the cells and what the catalogue already
 * holds, returns what would be written or every problem with its row. The
 * preview and the real import run this same function.
 *
 * Product columns may be filled on any row of the product; two different
 * values are an error. For products and variants that exist already, an empty
 * cell means "leave as it is".
 */

export const IMPORT_COLUMNS = [
  "product_slug",
  "product_name",
  "brand",
  "category",
  "status",
  "short_description",
  "description",
  "attributes",
  "specs",
  "sku",
  "options",
  "price",
  "compare_at_price",
  "stock",
  "weight_g",
] as const;
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];

const REQUIRED_COLUMNS = ["product_slug", "sku", "price"] as const;

export const IMPORT_MAX_ROWS = 1000;
export const IMPORT_MAX_BYTES = 1024 * 1024;

export type ImportRecord = {
  /** Row number as a spreadsheet shows it: the header is row 1. */
  line: number;
  cells: Partial<Record<ImportColumn, string>>;
};

/** What the import needs to know about the shop. */
export type ImportContext = {
  brands: ReadonlyArray<{ id: number; slug: string; name: string }>;
  categories: ReadonlyArray<{ id: number; slug: string; name: string }>;
  products: ReadonlyArray<{
    id: number;
    slug: string;
    status: ProductStatus;
    variants: ReadonlyArray<{
      id: number;
      sku: string;
      options: Readonly<Record<string, string>>;
      price: number;
      compareAtPrice: number | null;
      isActive: boolean;
      /** Highest price in flash sales that have not ended. */
      flashPrice?: number;
    }>;
  }>;
  /** Every SKU in the file that exists, with the product it belongs to. */
  skuOwners: ReadonlyMap<string, string>;
};

export type ImportIssue = {
  line: number;
  column: ImportColumn | null;
  message: string;
};

export type ImportSpec = { group: string; label: string; value: string };

/** `undefined` = the file says nothing about it. */
export type PlannedVariant = {
  line: number;
  id: number | null;
  sku: string;
  name?: string;
  options?: Record<string, string>;
  price: number;
  compareAtPrice?: number | null;
  stock?: number;
  weightG?: number;
};

export type PlannedProduct = {
  id: number | null;
  slug: string;
  name?: string;
  brandId?: number;
  categoryId?: number;
  status?: ProductStatus;
  shortDescription?: string;
  description?: string;
  attributes?: Array<{ key: ProductAttributeKey; value: string }>;
  specs?: ImportSpec[];
  variants: PlannedVariant[];
};

export type ImportPlan = {
  products: PlannedProduct[];
  /** Sorted by row. Anything here means that nothing may be written. */
  issues: ImportIssue[];
};

/** Problems with the header row, before any row is read. */
export function missingColumns(header: ReadonlyArray<string>): ImportColumn[] {
  return REQUIRED_COLUMNS.filter((column) => !header.includes(column));
}

const STATUS_WORDS = new Map<string, ProductStatus>(
  (["draft", "active", "archived"] as const).flatMap((status) => [
    [status, status],
    [normalize(PRODUCT_STATUS_LABELS[status]), status],
  ]),
);

/** "1.190.000", "1,190,000", "1190000₫" and "1190000" are the same amount. */
export function parseWholeNumber(text: string): number | null {
  const cleaned = text.replace(/[₫đ\s]/gi, "");
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(cleaned)) {
    return Number(cleaned.replace(/[.,]/g, ""));
  }
  return /^\d{1,12}$/.test(cleaned) ? Number(cleaned) : null;
}

/** "Switch=Gateron Yellow; Màu=Trắng" -> pairs in the order typed. */
function parsePairs(text: string): Array<[string, string]> | null {
  const pairs: Array<[string, string]> = [];
  for (const part of text.split(";")) {
    if (part.trim() === "") continue;
    const at = part.indexOf("=");
    const key = part.slice(0, at).trim();
    const value = part.slice(at + 1).trim();
    if (at === -1 || key === "" || value === "") return null;
    pairs.push([key, value]);
  }
  return pairs;
}

type Reader = {
  cell: (column: ImportColumn) => string;
  issue: (column: ImportColumn | null, message: string) => void;
};

function readNumber(
  { cell, issue }: Reader,
  column: ImportColumn,
  { min, max, what }: { min: number; max: number; what: string },
): number | undefined {
  const text = cell(column);
  if (text === "") return undefined;
  const value = parseWholeNumber(text);
  if (value === null) {
    issue(column, `${what} phải là số nguyên, đang là "${text.slice(0, 40)}"`);
    return undefined;
  }
  if (value < min || value > max) {
    issue(
      column,
      value < min
        ? `${what} phải từ ${min.toLocaleString("vi-VN")} trở lên`
        : `${what} tối đa ${max.toLocaleString("vi-VN")}`,
    );
    return undefined;
  }
  return value;
}

function readOptions({ cell, issue }: Reader) {
  const text = cell("options");
  if (text === "") return undefined;
  const pairs = parsePairs(text);
  if (!pairs || pairs.length === 0) {
    issue("options", "Viết theo mẫu: Switch=Gateron Yellow; Màu=Trắng");
    return undefined;
  }
  const names = pairs.map(([name]) => name.toLowerCase());
  if (new Set(names).size !== names.length) {
    issue("options", "Một tùy chọn được ghi hai lần");
    return undefined;
  }
  if (pairs.length > MAX_OPTION_GROUPS) {
    issue("options", `Tối đa ${MAX_OPTION_GROUPS} tùy chọn`);
    return undefined;
  }
  const values = pairs.map(([, value]) => value);
  if (
    pairs.some(
      ([name, value]) =>
        name.length > LIMITS.optionName || value.length > LIMITS.optionValue,
    ) ||
    variantName(values).length > LIMITS.variantName
  ) {
    issue("options", "Tên hoặc giá trị tùy chọn quá dài");
    return undefined;
  }
  return { options: Object.fromEntries(pairs), name: variantName(values) };
}

function readAttributes({ cell, issue }: Reader) {
  const text = cell("attributes");
  if (text === "") return undefined;
  const pairs = parsePairs(text);
  if (!pairs) {
    issue("attributes", "Viết theo mẫu: layout=75%; connectivity=Bluetooth");
    return undefined;
  }
  const found: Array<{ key: ProductAttributeKey; value: string }> = [];
  for (const [name, list] of pairs) {
    const key = PRODUCT_ATTRIBUTE_KEYS.find(
      (known) => known === name.toLowerCase(),
    );
    if (!key) {
      issue(
        "attributes",
        `Không có thuộc tính "${name.slice(0, 40)}". Dùng: ${PRODUCT_ATTRIBUTE_KEYS.join(", ")}`,
      );
      return undefined;
    }
    for (const value of list.split("|").map((item) => item.trim())) {
      if (value === "") continue;
      if (value.length > LIMITS.attributeValue) {
        issue("attributes", `Giá trị của ${key} quá dài`);
        return undefined;
      }
      if (!found.some((item) => item.key === key && item.value === value)) {
        found.push({ key, value });
      }
    }
  }
  return found;
}

function readSpecs({ cell, issue }: Reader): ImportSpec[] | undefined {
  const text = cell("specs");
  if (text === "") return undefined;
  const pairs = parsePairs(text);
  const specs = (pairs ?? []).map(([label, value]) => {
    const at = label.indexOf(">");
    return {
      group: at === -1 ? "Chung" : label.slice(0, at).trim(),
      label: label.slice(at + 1).trim(),
      value,
    };
  });
  if (
    !pairs ||
    specs.some((spec) => spec.group === "" || spec.label === "") ||
    specs.length > LIMITS.specs ||
    specs.some((spec) =>
      Object.values(spec).some((part) => part.length > LIMITS.specText),
    )
  ) {
    issue("specs", "Viết theo mẫu: Chung > Pin = 4000 mAh; Chung > Vỏ = Nhôm");
    return undefined;
  }
  return specs;
}

function readText(
  { cell, issue }: Reader,
  column: "product_name" | "short_description" | "description",
  max: number,
): string | undefined {
  const text = cell(column);
  if (text === "") return undefined;
  if (text.length > max) {
    issue(column, `Tối đa ${max.toLocaleString("vi-VN")} ký tự`);
    return undefined;
  }
  return column === "description" ? text : text.replace(/\s+/g, " ");
}

function readNamed(
  { cell, issue }: Reader,
  column: "brand" | "category",
  known: ReadonlyArray<{ id: number; slug: string; name: string }>,
): number | undefined {
  const text = cell(column);
  if (text === "") return undefined;
  const wanted = normalize(text);
  const found =
    known.find((row) => row.slug === text) ??
    known.find((row) => normalize(row.name) === wanted);
  if (!found) {
    issue(
      column,
      `Không có ${column === "brand" ? "thương hiệu" : "danh mục"} "${text.slice(0, 60)}"`,
    );
  }
  return found?.id;
}

const PRODUCT_COLUMNS = [
  "product_name",
  "brand",
  "category",
  "status",
  "short_description",
  "description",
  "attributes",
  "specs",
] as const satisfies ReadonlyArray<ImportColumn>;

export function planImport(
  records: ReadonlyArray<ImportRecord>,
  context: ImportContext,
): ImportPlan {
  const issues: ImportIssue[] = [];
  const groups = new Map<string, ImportRecord[]>();
  const skuLines = new Map<string, number>();
  const cellOf = (record: ImportRecord, column: ImportColumn) =>
    (record.cells[column] ?? "").trim();

  for (const record of records) {
    const slug = cellOf(record, "product_slug");
    if (slug === "") {
      issues.push({
        line: record.line,
        column: "product_slug",
        message: "Thiếu product_slug",
      });
    } else if (!SLUG_PATTERN.test(slug) || slug.length > LIMITS.slug) {
      issues.push({
        line: record.line,
        column: "product_slug",
        message: "Chỉ gồm chữ thường không dấu, số và dấu gạch ngang",
      });
    }
    // Rows without a usable slug are still checked, each on its own.
    const key = SLUG_PATTERN.test(slug) ? slug : `#${record.line}`;
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }

  const products: PlannedProduct[] = [];
  for (const [slug, rows] of groups) {
    const existing = context.products.find((row) => row.slug === slug) ?? null;
    const first = rows[0];
    if (!first) continue;
    const planned: PlannedProduct = {
      id: existing?.id ?? null,
      slug,
      variants: [],
    };

    // ---- product columns: one value per product ----
    for (const column of PRODUCT_COLUMNS) {
      const filled = rows.filter((row) => cellOf(row, column) !== "");
      const source = filled[0];
      if (!source) {
        if (
          !existing &&
          (column === "product_name" ||
            column === "brand" ||
            column === "category")
        ) {
          issues.push({
            line: first.line,
            column,
            message: `Sản phẩm mới cần có ${column}`,
          });
        }
        continue;
      }
      const text = cellOf(source, column);
      for (const row of filled) {
        if (cellOf(row, column) !== text) {
          issues.push({
            line: row.line,
            column,
            message: `Khác với dòng ${source.line} của cùng sản phẩm`,
          });
        }
      }
      const reader: Reader = {
        cell: () => text,
        issue: (at, message) =>
          issues.push({ line: source.line, column: at, message }),
      };
      switch (column) {
        case "product_name":
          planned.name = readText(reader, column, LIMITS.name);
          break;
        case "brand":
          planned.brandId = readNamed(reader, column, context.brands);
          break;
        case "category":
          planned.categoryId = readNamed(reader, column, context.categories);
          break;
        case "status":
          planned.status = STATUS_WORDS.get(normalize(text));
          if (!planned.status) {
            reader.issue(column, "Dùng một trong: draft, active, archived");
          }
          break;
        case "short_description":
          planned.shortDescription = readText(
            reader,
            column,
            LIMITS.shortDescription,
          );
          break;
        case "description":
          planned.description = readText(reader, column, LIMITS.description);
          break;
        case "attributes":
          planned.attributes = readAttributes(reader);
          break;
        case "specs":
          planned.specs = readSpecs(reader);
          break;
      }
    }

    // ---- one variant per row ----
    let optionNames: string | null = null;
    const optionLines = new Map<string, number>();
    const listed = new Set(rows.map((row) => normalizeSku(cellOf(row, "sku"))));
    for (const variant of existing?.variants ?? []) {
      // A variant that gets new options in this file frees its old ones.
      if (!listed.has(normalizeSku(variant.sku))) {
        optionLines.set(optionsKey(variant.options), 0);
        optionNames ??= optionNamesKey(variant.options);
      }
    }
    for (const record of rows) {
      const reader: Reader = {
        cell: (column) => cellOf(record, column),
        issue: (column, message) =>
          issues.push({ line: record.line, column, message }),
      };
      const sku = normalizeSku(cellOf(record, "sku"));
      if (sku === "") {
        reader.issue("sku", "Thiếu SKU");
      } else if (!SKU_PATTERN.test(sku) || sku.length > LIMITS.sku) {
        reader.issue("sku", "SKU chỉ gồm chữ không dấu, số, dấu - . _");
      } else {
        const earlier = skuLines.get(sku);
        if (earlier !== undefined) {
          reader.issue("sku", `SKU này đã có ở dòng ${earlier}`);
        } else {
          skuLines.set(sku, record.line);
        }
        const owner = context.skuOwners.get(sku);
        if (owner !== undefined && owner !== slug) {
          reader.issue("sku", `SKU này thuộc sản phẩm khác (${owner})`);
        }
      }

      const known =
        existing?.variants.find((row) => normalizeSku(row.sku) === sku) ?? null;
      const chosen = readOptions(reader);
      const options = chosen?.options ?? known?.options ?? {};
      if (chosen || cellOf(record, "options") === "") {
        const key = optionsKey(options);
        const taken = optionLines.get(key);
        if (taken !== undefined) {
          reader.issue(
            "options",
            taken === 0
              ? "Tổ hợp này đã có ở một biến thể khác của sản phẩm"
              : `Trùng tổ hợp với dòng ${taken}`,
          );
        } else {
          optionLines.set(key, record.line);
        }
        const names = optionNamesKey(options);
        optionNames ??= names;
        if (names !== optionNames) {
          reader.issue(
            "options",
            "Các biến thể của một sản phẩm phải có cùng tên tùy chọn",
          );
        }
      }

      if (reader.cell("price") === "") reader.issue("price", "Thiếu giá bán");
      const price = readNumber(reader, "price", {
        min: 1000,
        max: LIMITS.price,
        what: "Giá bán",
      });
      if (price !== undefined && known && known.price !== price) {
        const problem = priceUnderFlashSale(price, known.flashPrice);
        if (problem) reader.issue("price", problem);
      }
      const compareAtPrice = readNumber(reader, "compare_at_price", {
        min: 0,
        max: LIMITS.price,
        what: "Giá gạch ngang",
      });
      // 0 clears the struck-through price; an empty cell keeps it.
      const compare =
        compareAtPrice === undefined
          ? known?.compareAtPrice
          : compareAtPrice === 0
            ? null
            : compareAtPrice;
      if (price !== undefined && compare != null && compare <= price) {
        reader.issue(
          "compare_at_price",
          `Giá gạch ngang phải cao hơn giá bán (đang là ${compare.toLocaleString("vi-VN")})`,
        );
      }
      const stock = readNumber(reader, "stock", {
        min: 0,
        max: LIMITS.stock,
        what: "Tồn kho",
      });
      const weightG = readNumber(reader, "weight_g", {
        min: 1,
        max: LIMITS.weightG,
        what: "Khối lượng",
      });
      if (!known && weightG === undefined && reader.cell("weight_g") === "") {
        reader.issue("weight_g", "Biến thể mới cần có khối lượng (gram)");
      }

      planned.variants.push({
        line: record.line,
        id: known?.id ?? null,
        sku,
        name: chosen?.name ?? (known ? undefined : SINGLE_VARIANT_NAME),
        options: chosen?.options ?? (known ? undefined : {}),
        price: price ?? 0,
        compareAtPrice:
          compareAtPrice === undefined
            ? undefined
            : compareAtPrice === 0
              ? null
              : compareAtPrice,
        stock,
        weightG,
      });
    }

    // ---- the product as a whole ----
    const versions = existing?.variants ?? [];
    const added = planned.variants.filter((variant) => variant.id === null);
    if (versions.length + added.length > MAX_VARIANTS) {
      issues.push({
        line: first.line,
        column: null,
        message: `Một sản phẩm có tối đa ${MAX_VARIANTS} biến thể`,
      });
    }
    // The file cannot put a variant back on sale; new ones are on sale.
    const status = planned.status ?? existing?.status ?? "draft";
    if (
      status === "active" &&
      added.length === 0 &&
      !versions.some((variant) => variant.isActive)
    ) {
      issues.push({
        line: first.line,
        column: "status",
        message:
          "Mọi biến thể của sản phẩm này đang ngừng bán. Bật lại một biến thể trong trang sửa sản phẩm trước",
      });
    }
    products.push(planned);
  }

  issues.sort(
    (a, b) =>
      a.line - b.line ||
      (a.column ? IMPORT_COLUMNS.indexOf(a.column) : -1) -
        (b.column ? IMPORT_COLUMNS.indexOf(b.column) : -1),
  );
  return { products, issues };
}
