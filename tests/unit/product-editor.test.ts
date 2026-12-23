import { describe, expect, it } from "vitest";

import {
  blankProduct,
  blankVariant,
  draftOf,
  errorsByRow,
  moveItem,
  payloadOf,
  tabOf,
} from "@/components/admin/product-editor/draft";
import type { AdminProductDTO } from "@/lib/data/admin/products";
import { productSchema } from "@/lib/validation/admin/products";

const product: AdminProductDTO = {
  id: 5,
  slug: "ban-phim-a",
  name: "Bàn phím A",
  brandId: 1,
  categoryId: 3,
  status: "active",
  shortDescription: "Ngắn.",
  description: "Dài.",
  seoTitle: null,
  seoDescription: "Cho Google.",
  specs: [{ group: "Chung", label: "Pin", value: "4000 mAh" }],
  options: ["Switch", "Màu"],
  variants: [
    {
      id: 11,
      sku: "A-1",
      values: ["Yellow", "Trắng"],
      price: 1_000_000,
      compareAtPrice: 1_200_000,
      weightG: 900,
      stock: 4,
      isActive: true,
      imageId: 22,
      removable: false,
    },
    {
      id: 12,
      sku: "A-2",
      values: ["Yellow", "Đen"],
      price: 1_000_000,
      compareAtPrice: null,
      weightG: 900,
      stock: 0,
      isActive: false,
      imageId: null,
      removable: true,
    },
  ],
  images: [
    { id: 21, url: "/seed/a.svg", alt: "Trước" },
    { id: 22, url: "/seed/b.svg", alt: "" },
  ],
  attributes: [{ key: "layout", value: "75%" }],
  keptBecause: null,
};

describe("product draft", () => {
  it("sends back exactly what it was given", () => {
    const parsed = productSchema.parse(payloadOf(draftOf(product)));
    expect(parsed).toMatchObject({
      id: 5,
      seoTitle: null,
      options: ["Switch", "Màu"],
      variants: [
        { id: 11, price: 1_000_000, compareAtPrice: 1_200_000, imageIndex: 1 },
        { id: 12, compareAtPrice: null, isActive: false, imageIndex: null },
      ],
      images: [{ id: 21 }, { id: 22 }],
    });
  });

  it("lets the photo of a variant follow when the gallery is sorted", () => {
    const draft = draftOf(product);
    const sorted = { ...draft, images: moveItem(draft.images, 1, 0) };
    expect(payloadOf(sorted).variants[0]?.imageIndex).toBe(0);
    const without = { ...draft, images: draft.images.slice(0, 1) };
    expect(payloadOf(without).variants[0]?.imageIndex).toBeNull();
  });

  it("starts with one variant and reports what is missing", () => {
    const result = productSchema.safeParse(payloadOf(blankProduct()));
    const paths = result.error?.issues.map((issue) => issue.path.join("."));
    expect(paths).toEqual(
      expect.arrayContaining([
        "name",
        "slug",
        "brandId",
        "categoryId",
        "variants.0.sku",
        "variants.0.price",
        "variants.0.weightG",
      ]),
    );
  });

  it("keeps an error with its row and finds the tab", () => {
    const draft = {
      ...blankProduct(),
      variants: [blankVariant("x", 0), blankVariant("y", 0)],
    };
    expect(
      errorsByRow(
        { "variants.1.price": ["Nhập giá bán"], name: ["Nhập tên"] },
        draft,
      ),
    ).toEqual({ "y.price": ["Nhập giá bán"], name: ["Nhập tên"] });
    expect(
      ["variants.1.price", "options", "seoTitle", "images.0.url", "slug"].map(
        tabOf,
      ),
    ).toEqual(["variants", "variants", "seo", "images", "info"]);
  });
});

describe("moveItem", () => {
  it("moves one item and ignores places that do not exist", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, 2)).toEqual(["a", "b"]);
  });
});
