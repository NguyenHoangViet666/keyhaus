import { z } from "zod";

import { PRODUCT_ATTRIBUTE_KEYS, PRODUCT_STATUSES } from "@/lib/domain/enums";
import { IMPORT_MAX_BYTES } from "@/lib/domain/product-import";
import {
  normalizeSku,
  PRODUCT_LIMITS as LIMITS,
  SINGLE_VARIANT_NAME,
  SKU_PATTERN,
  SLUG_PATTERN,
} from "@/lib/domain/product-rules";
import {
  MAX_OPTION_GROUPS,
  MAX_VARIANTS,
  variantName,
} from "@/lib/domain/variant-matrix";

import { lineSchema } from "../common";
import { formId } from "./common";

/**
 * The product form sends one JSON value: lists of variants, images and specs
 * do not fit form fields. Error paths ("variants.2.price") point back at the
 * inputs. Numbers arrive as the text that was typed.
 */

const tooLong = (max: number) => `Tối đa ${max.toLocaleString("vi-VN")} ký tự`;

const line = (empty: string, max: number) =>
  lineSchema(empty, max, tooLong(max));

const optionalLine = (max: number) =>
  z
    .string()
    .optional()
    .transform((value) => (value ?? "").trim().replace(/\s+/g, " "))
    .pipe(z.string().max(max, tooLong(max)));

const nullableLine = (max: number) =>
  optionalLine(max).transform((value) => (value === "" ? null : value));

const amount = (empty: string, { min, max }: { min: number; max: number }) =>
  z
    .string({ error: empty })
    .transform((value) => value.replace(/[.\s₫]/g, ""))
    .pipe(
      z
        .string()
        .min(1, empty)
        .regex(/^\d{1,12}$/, "Nhập số nguyên"),
    )
    .transform(Number)
    .pipe(
      z
        .number()
        .min(min, `Từ ${min.toLocaleString("vi-VN")} trở lên`)
        .max(max, `Tối đa ${max.toLocaleString("vi-VN")}`),
    );

export const slugField = z
  .string({ error: "Nhập đường dẫn" })
  .trim()
  .min(1, "Nhập đường dẫn")
  .max(LIMITS.slug, tooLong(LIMITS.slug))
  .regex(
    SLUG_PATTERN,
    "Chỉ gồm chữ thường không dấu, số và dấu gạch ngang, ví dụ ban-phim-75",
  );

const rowId = z.number().int().positive().nullable();

const pickedId = (empty: string) =>
  z.string({ error: empty }).min(1, empty).pipe(formId);

const variantSchema = z.object({
  id: rowId,
  sku: z
    .string({ error: "Nhập SKU" })
    .transform(normalizeSku)
    .pipe(
      z
        .string()
        .min(1, "Nhập SKU")
        .max(LIMITS.sku, tooLong(LIMITS.sku))
        .regex(SKU_PATTERN, "Chỉ gồm chữ không dấu, số, dấu - . _"),
    ),
  /** One value per option of the product, in the same order. */
  values: z
    .array(line("Nhập giá trị", LIMITS.optionValue))
    .max(MAX_OPTION_GROUPS),
  price: amount("Nhập giá bán", { min: 1000, max: LIMITS.price }),
  compareAtPrice: z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .pipe(
      z.union([
        z.null(),
        amount("Nhập giá gạch ngang", { min: 1000, max: LIMITS.price }),
      ]),
    ),
  weightG: amount("Nhập khối lượng", { min: 1, max: LIMITS.weightG }),
  /** Only read for new variants: later changes go through the stock page. */
  stock: z
    .string()
    .trim()
    .transform((value) => (value === "" ? "0" : value))
    .pipe(amount("Nhập tồn kho", { min: 0, max: LIMITS.stock })),
  isActive: z.boolean(),
  imageIndex: z.number().int().min(0).max(LIMITS.images).nullable(),
});

export const productSchema = z
  .object({
    id: rowId,
    name: line("Nhập tên sản phẩm", LIMITS.name),
    slug: slugField,
    brandId: pickedId("Chọn thương hiệu"),
    categoryId: pickedId("Chọn danh mục"),
    status: z.enum(PRODUCT_STATUSES, { error: "Chọn trạng thái" }),
    shortDescription: optionalLine(LIMITS.shortDescription),
    description: z
      .string()
      .transform((value) => value.replace(/\r\n/g, "\n").trim())
      .pipe(z.string().max(LIMITS.description, tooLong(LIMITS.description))),
    seoTitle: nullableLine(LIMITS.seoTitle),
    seoDescription: nullableLine(LIMITS.seoDescription),
    options: z
      .array(line("Nhập tên tùy chọn", LIMITS.optionName))
      .max(MAX_OPTION_GROUPS, `Tối đa ${MAX_OPTION_GROUPS} tùy chọn`)
      .refine(
        (names) =>
          new Set(names.map((name) => name.toLowerCase())).size ===
          names.length,
        "Hai tùy chọn trùng tên",
      ),
    variants: z
      .array(variantSchema)
      .min(1, "Sản phẩm cần ít nhất một biến thể")
      .max(MAX_VARIANTS, `Tối đa ${MAX_VARIANTS} biến thể`),
    removedVariantIds: z.array(z.number().int().positive()).max(MAX_VARIANTS),
    images: z
      .array(
        z.object({
          id: rowId,
          url: z.string().max(500),
          alt: optionalLine(LIMITS.imageAlt),
        }),
      )
      .max(LIMITS.images, `Tối đa ${LIMITS.images} ảnh`),
    attributes: z
      .array(
        z.object({
          key: z.enum(PRODUCT_ATTRIBUTE_KEYS),
          value: line("Nhập giá trị", LIMITS.attributeValue),
        }),
      )
      .max(PRODUCT_ATTRIBUTE_KEYS.length * LIMITS.attributeValues),
    specs: z
      .array(
        z.object({
          group: line("Nhập nhóm", LIMITS.specText),
          label: line("Nhập tên thông số", LIMITS.specText),
          value: line("Nhập giá trị", LIMITS.specText),
        }),
      )
      .max(LIMITS.specs, `Tối đa ${LIMITS.specs} dòng`),
  })
  .superRefine((product, ctx) => {
    product.variants.forEach((variant, index) => {
      if (variant.values.length !== product.options.length) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", index, "options"],
          message: "Mỗi tùy chọn cần một giá trị",
        });
      }
      if (variantName(variant.values).length > LIMITS.variantName) {
        ctx.addIssue({
          code: "custom",
          path: ["variants", index, "options"],
          message: "Các giá trị cộng lại quá dài",
        });
      }
    });
  });

export type ProductInput = z.output<typeof productSchema>;
/** What the browser sends. */
export type ProductPayload = z.input<typeof productSchema>;

/** Name and options of a variant out of its values. */
export function variantIdentity(
  options: ReadonlyArray<string>,
  values: ReadonlyArray<string>,
): { name: string; options: Record<string, string> } {
  return options.length === 0
    ? { name: SINGLE_VARIANT_NAME, options: {} }
    : {
        name: variantName(values),
        options: Object.fromEntries(
          options.map((name, index) => [name, values[index] ?? ""]),
        ),
      };
}

export const productStatusSchema = z.object({
  id: formId,
  status: z.enum(PRODUCT_STATUSES, { error: "Chọn trạng thái" }),
});

export const recordIdSchema = z.object({ id: formId });

export const importFileSchema = z.object({
  file: z
    .file({ error: "Chọn file CSV." })
    .min(1, "File này trống.")
    .max(
      IMPORT_MAX_BYTES,
      "File nặng quá 1 MB. Chia thành nhiều file nhỏ hơn.",
    ),
});

// Categories and brands --------------------------------------------------------

export const categorySchema = z.object({
  id: formId.optional(),
  name: line("Nhập tên danh mục", 120),
  slug: slugField,
  parentId: z
    .string()
    .optional()
    .transform((value) => value || null)
    .pipe(z.union([z.null(), formId])),
  description: optionalLine(500),
  sort: amount("Nhập thứ tự", { min: 0, max: 9999 }),
  isActive: z
    .string()
    .optional()
    .transform((value) => value === "on"),
});

export const brandSchema = z.object({
  id: formId.optional(),
  name: line("Nhập tên thương hiệu", 120),
  slug: slugField,
  description: optionalLine(500),
  logoUrl: z
    .string()
    .max(500)
    .optional()
    .transform((value) => value || null),
});
