import { describe, expect, it } from "vitest";

import type { ProductDetailDTO, VariantDTO } from "@/lib/data/catalog-types";
import { stockInfo } from "@/lib/domain/stock";
import { timeLeft } from "@/lib/ui/countdown";
import { productJsonLd } from "@/lib/ui/product-json-ld";
import { PLACEHOLDER_SLUG, slugParams } from "@/lib/ui/static-params";

describe("timeLeft", () => {
  it("splits days and a two-digit clock", () => {
    expect(timeLeft(8_073_000)).toEqual({ days: 0, clock: "02:14:33" });
    expect(timeLeft(2 * 86_400_000 + 5000)).toEqual({
      days: 2,
      clock: "00:00:05",
    });
  });

  it("shows the last started second and never goes negative", () => {
    expect(timeLeft(1).clock).toBe("00:00:01");
    expect(timeLeft(0).clock).toBe("00:00:00");
    expect(timeLeft(-5000)).toEqual({ days: 0, clock: "00:00:00" });
  });
});

describe("slugParams", () => {
  it("puts the placeholder first, also when there are no slugs", () => {
    expect(slugParams(["a", "b"])).toEqual([
      { slug: PLACEHOLDER_SLUG },
      { slug: "a" },
      { slug: "b" },
    ]);
    expect(slugParams([])).toEqual([{ slug: PLACEHOLDER_SLUG }]);
  });
});

describe("productJsonLd", () => {
  const asOf = Date.UTC(2026, 11, 20, 5);
  const variant = (overrides: Partial<VariantDTO>): VariantDTO => ({
    id: 1,
    sku: "KB-1",
    name: "Xám",
    options: { Màu: "Xám" },
    price: 1_000_000,
    compareAtPrice: null,
    stock: stockInfo(20),
    inStock: true,
    imageIndex: null,
    offer: null,
    ...overrides,
  });
  const product = (overrides: Partial<ProductDetailDTO>): ProductDetailDTO => ({
    id: 7,
    slug: "ban-phim-a",
    name: "Bàn phím A",
    brand: { name: "Nordkey", slug: "nordkey" },
    category: {
      id: 3,
      name: "Bàn phím 75%",
      slug: "ban-phim-75",
      hasPage: true,
      parent: null,
    },
    seoTitle: null,
    seoDescription: null,
    shortDescription: "Mô tả ngắn.",
    description: "",
    specs: [],
    images: [{ url: "/seed/a.svg", alt: "", width: 800, height: 600 }],
    variants: [variant({})],
    ratingAvg: 0,
    ratingCount: 0,
    soldCount: 0,
    asOf,
    ...overrides,
  });
  const offers = (value: Record<string, unknown>) =>
    value.offers as Array<Record<string, unknown>>;

  it("gives price, stock and an absolute link per variant", () => {
    const data = productJsonLd(
      product({
        variants: [
          variant({}),
          variant({ id: 2, sku: "KB 2", price: 1_200_000, inStock: false }),
        ],
      }),
      "https://shop.test",
    );
    expect(data.image).toEqual(["https://shop.test/seed/a.svg"]);
    expect(offers(data)).toMatchObject([
      {
        price: 1_000_000,
        priceCurrency: "VND",
        availability: "https://schema.org/InStock",
        url: "https://shop.test/p/ban-phim-a?v=KB-1",
      },
      {
        price: 1_200_000,
        availability: "https://schema.org/OutOfStock",
        url: "https://shop.test/p/ban-phim-a?v=KB%202",
      },
    ]);
  });

  it("adds the rating only when there are reviews", () => {
    const site = "https://shop.test";
    expect(productJsonLd(product({}), site)).not.toHaveProperty(
      "aggregateRating",
    );
    expect(
      productJsonLd(product({ ratingAvg: 4.5, ratingCount: 2 }), site)
        .aggregateRating,
    ).toMatchObject({ ratingValue: 4.5, reviewCount: 2 });
  });

  it("dates a flash price, and ignores a sale that is not running", () => {
    const offer = {
      flashSaleItemId: 9,
      salePrice: 800_000,
      quota: 10,
      sold: 1,
      startsAt: asOf - 1000,
      endsAt: asOf + 3_600_000,
    };
    const live = productJsonLd(
      product({ variants: [variant({ offer })] }),
      "https://shop.test",
    );
    expect(offers(live)[0]).toMatchObject({
      price: 800_000,
      priceValidUntil: "2026-12-20T06:00:00.000Z",
    });
    const later = productJsonLd(
      product({
        variants: [variant({ offer: { ...offer, startsAt: asOf + 1 } })],
      }),
      "https://shop.test",
    );
    expect(offers(later)[0]).toMatchObject({ price: 1_000_000 });
    expect(offers(later)[0]).not.toHaveProperty("priceValidUntil");
  });
});
