import type { ProductStatus } from "./enums";

/** Limits of catalogue fields, shared by the admin forms and the CSV import. */
export const PRODUCT_LIMITS = {
  name: 200,
  slug: 191,
  shortDescription: 300,
  description: 20_000,
  seoTitle: 120,
  seoDescription: 300,
  sku: 64,
  optionName: 40,
  optionValue: 80,
  variantName: 120,
  attributeValue: 80,
  attributeValues: 12,
  specs: 60,
  specText: 300,
  images: 12,
  imageAlt: 200,
  /** 1 tỷ đồng: far above any keyboard, far below the column. */
  price: 1_000_000_000,
  stock: 100_000,
  weightG: 100_000,
} as const;

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Shown in `?v=SKU` and typed by people: no spaces. */
export const SKU_PATTERN = /^[A-Z0-9](?:[A-Z0-9._-]*[A-Z0-9])?$/;

export const normalizeSku = (sku: string): string => sku.trim().toUpperCase();

/** Variant of a product that comes in one version only. */
export const SINGLE_VARIANT_NAME = "Mặc định";

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  draft: "Bản nháp",
  active: "Đang bán",
  archived: "Ngừng bán",
};

/** Lowest and highest price on sale; both 0 without a variant on sale. */
export function priceRange(
  variants: ReadonlyArray<{ price: number; isActive: boolean }>,
): { minPrice: number; maxPrice: number } {
  const prices = variants
    .filter((variant) => variant.isActive)
    .map((variant) => variant.price);
  return prices.length === 0
    ? { minPrice: 0, maxPrice: 0 }
    : { minPrice: Math.min(...prices), maxPrice: Math.max(...prices) };
}
