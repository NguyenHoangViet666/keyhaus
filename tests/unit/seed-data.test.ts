import { describe, expect, it } from "vitest";

import { PRODUCT_ATTRIBUTE_KEYS, type ProductAttributeKey } from "@/lib/domain/enums";
import { slugify } from "@/lib/domain/text";

import { BRANDS, CATEGORIES, PRODUCTS } from "../../scripts/seed/catalog";
import {
  couponDiscount,
  floor1000,
  isValidPointsUse,
  pointsEarned,
  shippingFee,
  type SeedCoupon,
} from "../../scripts/seed/order-math";
import { Random } from "../../scripts/seed/random";
import { keyboardTopSvg, mousePadSvg, stripBannerSvg } from "../../scripts/seed/svg";

// Pure checks of the seed definitions (PLAN 11). The database side is covered
// by tests/integration/seed.test.ts.

const active = PRODUCTS.filter((p) => p.status === "active");
const allVariants = PRODUCTS.flatMap((p) => p.variants);
const keyboards = PRODUCTS.filter((p) => p.kind === "keyboard");

describe("seed catalog", () => {
  it("meets the Phase 1 size targets", () => {
    expect(active.length).toBeGreaterThanOrEqual(40);
    expect(active.flatMap((p) => p.variants).length).toBeGreaterThanOrEqual(120);
  });

  it("uses unique slugs and SKUs", () => {
    expect(new Set(PRODUCTS.map((p) => p.slug)).size).toBe(PRODUCTS.length);
    expect(new Set(allVariants.map((v) => v.sku)).size).toBe(allVariants.length);
    for (const product of PRODUCTS) expect(product.slug).toBe(slugify(product.slug));
    for (const variant of allVariants) expect(variant.sku).toMatch(/^[A-Z0-9-]{3,64}$/);
  });

  it("references known brands and leaf categories", () => {
    const brandSlugs = new Set(BRANDS.map((b) => b.slug));
    const parents = new Set(CATEGORIES.map((c) => c.parent).filter(Boolean));
    const categorySlugs = new Set(CATEGORIES.map((c) => c.slug));
    for (const product of PRODUCTS) {
      expect(brandSlugs.has(product.brand), product.slug).toBe(true);
      expect(categorySlugs.has(product.category), product.slug).toBe(true);
      expect(parents.has(product.category), `${product.slug} sits in a parent category`).toBe(false);
    }
  });

  it("prices in whole thousands of VND, compare-at above price", () => {
    for (const variant of allVariants) {
      expect(Number.isInteger(variant.price), variant.sku).toBe(true);
      expect(variant.price % 1000, variant.sku).toBe(0);
      expect(variant.price, variant.sku).toBeGreaterThanOrEqual(150_000);
      expect(variant.price, variant.sku).toBeLessThanOrEqual(4_500_000);
      if (variant.compareAtPrice !== undefined) {
        expect(variant.compareAtPrice, variant.sku).toBeGreaterThan(variant.price);
      }
      expect(variant.targetStock, variant.sku).toBeGreaterThanOrEqual(0);
      expect(variant.weightG, variant.sku).toBeGreaterThan(0);
    }
  });

  it("gives keyboards 2-3 switch options and 1-3 colours", () => {
    expect(keyboards.length).toBeGreaterThanOrEqual(20);
    for (const keyboard of keyboards) {
      const switches = new Set(keyboard.variants.map((v) => v.options["Switch"]));
      const colors = new Set(keyboard.variants.map((v) => v.options["Màu"]));
      expect(switches.has(undefined) || colors.has(undefined), keyboard.slug).toBe(false);
      expect(switches.size, keyboard.slug).toBeGreaterThanOrEqual(2);
      expect(switches.size, keyboard.slug).toBeLessThanOrEqual(3);
      expect(colors.size, keyboard.slug).toBeGreaterThanOrEqual(1);
      expect(colors.size, keyboard.slug).toBeLessThanOrEqual(3);
      expect(keyboard.variants, keyboard.slug).toHaveLength(switches.size * colors.size);
    }
  });

  it("only uses the filter attribute keys, with keyboards fully described", () => {
    for (const product of PRODUCTS) {
      for (const [key] of product.attributes) {
        expect(PRODUCT_ATTRIBUTE_KEYS, product.slug).toContain(key);
      }
    }
    const required: ProductAttributeKey[] = ["layout", "connectivity", "hotswap", "switch_type", "mount", "material"];
    for (const keyboard of keyboards) {
      const keys = new Set(keyboard.attributes.map(([key]) => key));
      for (const key of required) expect(keys.has(key), `${keyboard.slug} ${key}`).toBe(true);
    }
  });

  it("points variant images at existing product images", () => {
    for (const product of PRODUCTS) {
      expect(product.images.length, product.slug).toBeGreaterThan(0);
      for (const variant of product.variants) {
        if (variant.imageIndex !== undefined) {
          expect(product.images[variant.imageIndex], variant.sku).toBeDefined();
        }
      }
      for (const image of product.images) {
        expect(image.file).toMatch(/^[a-z0-9-]+\.svg$/);
        expect(image.alt.length).toBeGreaterThan(0);
      }
    }
  });

  it("has the draft, the fully sold-out product and an inactive variant", () => {
    expect(PRODUCTS.filter((p) => p.status === "draft")).toHaveLength(1);
    expect(PRODUCTS.some((p) => p.status === "active" && p.variants.every((v) => v.targetStock === 0))).toBe(true);
    expect(allVariants.some((v) => v.isActive === false)).toBe(true);
  });

  it("writes specs as {group,label,value} with Vietnamese copy", () => {
    for (const product of PRODUCTS) {
      expect(product.specs.length, product.slug).toBeGreaterThan(0);
      for (const spec of product.specs) {
        expect(spec.group && spec.label && spec.value, product.slug).toBeTruthy();
      }
      expect(product.description.length, product.slug).toBeGreaterThan(80);
    }
  });
});

describe("seed order math (mirrors PLAN 6.3-6.6)", () => {
  const coupon = (overrides: Partial<SeedCoupon>): SeedCoupon => ({
    code: "X",
    type: "percent",
    value: 10,
    maxDiscount: null,
    minSubtotal: 0,
    startsAt: new Date(0),
    endsAt: new Date(0),
    usageLimit: null,
    perUserLimit: 1,
    appliesToFlashSale: false,
    ...overrides,
  });

  it("rounds discounts down to whole thousands", () => {
    expect(floor1000(12_999)).toBe(12_000);
    expect(couponDiscount(coupon({ value: 10 }), 1_234_567)).toBe(123_000);
    expect(couponDiscount(coupon({ value: 10, maxDiscount: 100_000 }), 1_500_000)).toBe(100_000);
    expect(couponDiscount(coupon({ type: "fixed", value: 50_000 }), 30_000)).toBe(30_000);
    expect(couponDiscount(coupon({ type: "free_shipping", value: 0 }), 900_000)).toBe(0);
  });

  it("charges shipping by distance from the warehouse and by weight", () => {
    expect(shippingFee("HY", "HY", 800)).toBe(20_000);
    expect(shippingFee("HN", "HY", 1000)).toBe(30_000);
    expect(shippingFee("HN", "HY", 1001)).toBe(35_000);
    expect(shippingFee("HN", "HY", 2000)).toBe(40_000);
    expect(shippingFee("HCM", "HY", 1600)).toBe(54_000);
    expect(shippingFee("HY", "HY", 1500)).toBe(23_000);
  });

  it("validates points use and computes earned points", () => {
    expect(isValidPointsUse(0, 100_000)).toBe(true);
    expect(isValidPointsUse(40, 1_000_000)).toBe(false);
    expect(isValidPointsUse(55, 1_000_000)).toBe(false);
    expect(isValidPointsUse(500, 100_000)).toBe(true);
    expect(isValidPointsUse(510, 100_000)).toBe(false);
    expect(pointsEarned(1_259_000, 0)).toBe(125);
    expect(pointsEarned(1_259_000, 10_000)).toBe(124);
  });
});

describe("seed helpers are deterministic", () => {
  it("Random produces the same sequence for the same seed", () => {
    const a = new Random(20261219);
    const b = new Random(20261219);
    const seqA = Array.from({ length: 20 }, () => a.next());
    expect(Array.from({ length: 20 }, () => b.next())).toEqual(seqA);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    const r = new Random(1);
    for (let i = 0; i < 200; i += 1) {
      const n = r.int(3, 5);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(5);
    }
    expect(new Random(7).shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(() => new Random(1).pick([])).toThrow();
  });

  it("renders SVGs as well-formed, self-contained documents", () => {
    const colors = { case: "#26262A", keycap: "#3A3A3F", mod: "#1E1E22" };
    const svgs = [
      keyboardTopSvg("Nordkey N75", "75%", colors),
      keyboardTopSvg("Slate Full", "Full", colors),
      mousePadSvg("Lót chuột", "#2B2B2B", "topo"),
      stripBannerSvg("Miễn phí vận chuyển & đổi trả <7 ngày>"),
    ];
    for (const svg of svgs) {
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(svg.trimEnd().endsWith("</svg>")).toBe(true);
      expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/); // no external fetches
      expect(svg).not.toMatch(/<script/i);
    }
    expect(keyboardTopSvg("Nordkey N75", "75%", colors)).toBe(svgs[0]);
    expect(svgs[3]).not.toContain("<7 ngày>");
  });
});
