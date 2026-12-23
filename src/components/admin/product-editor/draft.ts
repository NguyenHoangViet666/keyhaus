import type { AdminProductDTO } from "@/lib/data/admin/products";
import type { ProductAttributeKey, ProductStatus } from "@/lib/domain/enums";
import type { ProductPayload } from "@/lib/validation/admin/products";

/**
 * What the product form holds while somebody types. Rows have a key of their
 * own, so that errors, focus and drag and drop follow a row that moves.
 */

export type VariantDraft = {
  key: string;
  id: number | null;
  sku: string;
  /** One per option of the product, in the same order. */
  values: string[];
  price: string;
  compareAtPrice: string;
  weightG: string;
  /** Opening stock of a new variant. */
  stock: string;
  onHand: number;
  isActive: boolean;
  imageKey: string;
  removable: boolean;
};
export type ImageDraft = {
  key: string;
  id: number | null;
  url: string;
  alt: string;
};
export type SpecDraft = {
  key: string;
  group: string;
  label: string;
  value: string;
};
export type OptionDraft = {
  key: string;
  name: string;
  /** Values for the generator, separated by commas. */
  values: string;
};

export type ProductDraft = {
  id: number | null;
  name: string;
  slug: string;
  brandId: string;
  categoryId: string;
  status: ProductStatus;
  shortDescription: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  options: OptionDraft[];
  variants: VariantDraft[];
  removedVariantIds: number[];
  images: ImageDraft[];
  attributes: Array<{ key: ProductAttributeKey; value: string }>;
  specs: SpecDraft[];
};

export const newKey = (): string => crypto.randomUUID();

const imageKeyOf = (id: number | null): string =>
  id === null ? "" : `image-${id}`;

export const blankVariant = (key: string, options: number): VariantDraft => ({
  key,
  id: null,
  sku: "",
  values: Array.from({ length: options }, () => ""),
  price: "",
  compareAtPrice: "",
  weightG: "",
  stock: "",
  onHand: 0,
  isActive: true,
  imageKey: "",
  removable: true,
});

export const blankProduct = (): ProductDraft => ({
  id: null,
  name: "",
  slug: "",
  brandId: "",
  categoryId: "",
  status: "draft",
  shortDescription: "",
  description: "",
  seoTitle: "",
  seoDescription: "",
  options: [],
  // A fixed key: the server and the browser have to agree on the first row.
  variants: [blankVariant("first", 0)],
  removedVariantIds: [],
  images: [],
  attributes: [],
  specs: [],
});

export function draftOf(product: AdminProductDTO): ProductDraft {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    brandId: String(product.brandId),
    categoryId: String(product.categoryId),
    status: product.status,
    shortDescription: product.shortDescription,
    description: product.description,
    seoTitle: product.seoTitle ?? "",
    seoDescription: product.seoDescription ?? "",
    options: product.options.map((name, index) => ({
      key: `option-${index}`,
      name,
      values: [
        ...new Set(product.variants.map((variant) => variant.values[index])),
      ].join(", "),
    })),
    variants: product.variants.map((variant) => ({
      key: `variant-${variant.id}`,
      id: variant.id,
      sku: variant.sku,
      values: variant.values,
      price: String(variant.price),
      compareAtPrice: variant.compareAtPrice?.toString() ?? "",
      weightG: String(variant.weightG),
      stock: "",
      onHand: variant.stock,
      isActive: variant.isActive,
      imageKey: imageKeyOf(variant.imageId),
      removable: variant.removable,
    })),
    removedVariantIds: [],
    images: product.images.map((image) => ({
      key: imageKeyOf(image.id),
      id: image.id,
      url: image.url,
      alt: image.alt,
    })),
    attributes: product.attributes,
    specs: product.specs.map((spec, index) => ({
      key: `spec-${index}`,
      group: spec.group,
      label: spec.label,
      value: spec.value,
    })),
  };
}

export function payloadOf(draft: ProductDraft): ProductPayload {
  const position = new Map(
    draft.images.map((image, index) => [image.key, index]),
  );
  return {
    id: draft.id,
    name: draft.name,
    slug: draft.slug,
    brandId: draft.brandId,
    categoryId: draft.categoryId,
    status: draft.status,
    shortDescription: draft.shortDescription,
    description: draft.description,
    seoTitle: draft.seoTitle,
    seoDescription: draft.seoDescription,
    options: draft.options.map((option) => option.name),
    variants: draft.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      values: variant.values,
      price: variant.price,
      compareAtPrice: variant.compareAtPrice,
      weightG: variant.weightG,
      stock: variant.stock,
      isActive: variant.isActive,
      imageIndex: position.get(variant.imageKey) ?? null,
    })),
    removedVariantIds: draft.removedVariantIds,
    images: draft.images.map(({ id, url, alt }) => ({ id, url, alt })),
    attributes: draft.attributes,
    specs: draft.specs.map(({ group, label, value }) => ({
      group,
      label,
      value,
    })),
  };
}

export type DraftErrors = Readonly<Record<string, string[]>>;

/** "variants.2.price" -> "<key of that row>.price". */
export function errorsByRow(
  errors: DraftErrors,
  draft: ProductDraft,
): DraftErrors {
  const rows: Record<string, ReadonlyArray<{ key: string }>> = {
    variants: draft.variants,
    images: draft.images,
    specs: draft.specs,
    options: draft.options,
  };
  return Object.fromEntries(
    Object.entries(errors).map(([path, messages]) => {
      const [list = "", index, ...rest] = path.split(".");
      const row = index === undefined ? null : rows[list]?.[Number(index)];
      return [row ? [row.key, ...rest].join(".") : path, messages];
    }),
  );
}

export const TABS = [
  { value: "info", label: "Thông tin" },
  { value: "variants", label: "Biến thể" },
  { value: "images", label: "Ảnh" },
  { value: "attributes", label: "Thuộc tính" },
  { value: "specs", label: "Thông số" },
  { value: "seo", label: "SEO" },
] as const;
export type TabName = (typeof TABS)[number]["value"];

/** Tab that shows the field of an error path from the server. */
export function tabOf(path: string): TabName {
  const [field = ""] = path.split(".");
  if (field === "variants" || field === "options") return "variants";
  if (field === "images") return "images";
  if (field === "attributes") return "attributes";
  if (field === "specs") return "specs";
  if (field === "seoTitle" || field === "seoDescription") return "seo";
  return "info";
}

/** Moves one item of a list; out of range changes nothing. */
export function moveItem<T>(
  list: ReadonlyArray<T>,
  from: number,
  to: number,
): T[] {
  const next = [...list];
  if (from === to || to < 0 || to >= list.length) return next;
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}
