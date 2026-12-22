import { describe, expect, it } from "vitest";

import {
  cardPrice,
  cardPrices,
  flashUnitsLeft,
  isFlashOfferLive,
  resolveVariantPrice,
  salePhase,
  type FlashOffer,
} from "@/lib/domain/pricing";

const START = Date.UTC(2026, 11, 20, 1);
const END = Date.UTC(2026, 11, 20, 7);
const DURING = START + 60_000;

const offer = (over: Partial<FlashOffer> = {}): FlashOffer => ({
  flashSaleItemId: 9,
  salePrice: 1_090_000,
  quota: 10,
  sold: 3,
  startsAt: START,
  endsAt: END,
  ...over,
});

const n75 = { price: 1_290_000, compareAtPrice: null };

describe("salePhase (starts_at <= now < ends_at)", () => {
  it.each([
    [START - 1, "upcoming"],
    [START, "running"],
    [END - 1, "running"],
    [END, "ended"],
  ])("at %i is %s", (now, phase) => {
    expect(salePhase({ startsAt: START, endsAt: END }, now)).toBe(phase);
  });
});

describe("resolveVariantPrice (PLAN 6.1)", () => {
  it("uses the flash price while the sale runs and strikes the normal price", () => {
    expect(resolveVariantPrice(n75, offer(), DURING)).toEqual({
      unitPrice: 1_090_000,
      originalPrice: 1_290_000,
      flashSaleItemId: 9,
    });
  });

  it("strikes variants.price, not compare_at_price, during a flash sale", () => {
    expect(
      resolveVariantPrice(
        { price: 1_290_000, compareAtPrice: 1_500_000 },
        offer(),
        DURING,
      ).originalPrice,
    ).toBe(1_290_000);
  });

  it.each([
    ["before the sale", offer(), START - 1],
    ["at the exact end", offer(), END],
    ["when the quota is sold out", offer({ sold: 10 }), DURING],
    ["without any offer", null, DURING],
  ])("falls back to the normal price %s", (_label, item, now) => {
    expect(resolveVariantPrice(n75, item, now)).toEqual({
      unitPrice: 1_290_000,
      originalPrice: null,
      flashSaleItemId: null,
    });
  });

  it("shows compare_at_price only when it is above the price", () => {
    expect(
      resolveVariantPrice({ price: 1000, compareAtPrice: 2000 }, null, 0)
        .originalPrice,
    ).toBe(2000);
    expect(
      resolveVariantPrice({ price: 1000, compareAtPrice: 1000 }, null, 0)
        .originalPrice,
    ).toBeNull();
  });

  it("counts units left and never goes below zero", () => {
    expect(flashUnitsLeft({ quota: 10, sold: 3 })).toBe(7);
    expect(flashUnitsLeft({ quota: 3, sold: 5 })).toBe(0);
    expect(isFlashOfferLive(offer({ quota: 0, sold: 0 }), DURING)).toBe(false);
  });
});

describe("cardPrice", () => {
  const plain = (unitPrice: number, originalPrice: number | null = null) => ({
    unitPrice,
    originalPrice,
    flashSaleItemId: null,
  });

  it("shows the cheapest variant and says 'from' when others cost more", () => {
    expect(cardPrice([plain(350_000), plain(150_000), plain(280_000)])).toEqual(
      {
        price: 150_000,
        compareAtPrice: null,
        from: true,
      },
    );
  });

  it("drops 'from' when every variant costs the same", () => {
    expect(cardPrice([plain(890_000), plain(890_000)])?.from).toBe(false);
  });

  it("prefers the discounted one among equally cheap variants", () => {
    expect(
      cardPrice([plain(500_000), plain(500_000, 700_000)])?.compareAtPrice,
    ).toBe(700_000);
  });

  it("has no price without variants", () => {
    expect(cardPrice([])).toBeNull();
  });
});

describe("cardPrices: both faces of a cached card", () => {
  it("returns the sale face with its window while the sale runs", () => {
    expect(
      cardPrices(
        [
          { ...n75, offer: offer() },
          { ...n75, offer: null },
        ],
        DURING,
      ),
    ).toEqual({
      regular: { price: 1_290_000, compareAtPrice: null, from: false },
      flash: {
        price: 1_090_000,
        compareAtPrice: 1_290_000,
        from: true,
        startsAt: START,
        endsAt: END,
      },
    });
  });

  it("prepares the sale face before the sale starts", () => {
    expect(
      cardPrices([{ ...n75, offer: offer() }], START - 1)?.flash,
    ).toMatchObject({ price: 1_090_000, startsAt: START });
  });

  it("has no sale face once the sale is over or sold out", () => {
    expect(cardPrices([{ ...n75, offer: offer() }], END)?.flash).toBeNull();
    expect(
      cardPrices([{ ...n75, offer: offer({ sold: 10 }) }], DURING)?.flash,
    ).toBeNull();
  });

  it("ignores a sale that does not lower the price the card shows", () => {
    const variants = [
      { price: 150_000, compareAtPrice: null, offer: null },
      {
        price: 350_000,
        compareAtPrice: null,
        offer: offer({ salePrice: 300_000 }),
      },
    ];
    expect(cardPrices(variants, DURING)).toMatchObject({
      regular: { price: 150_000, from: true },
      flash: null,
    });
  });

  it("picks the running sale over a later one", () => {
    const later = offer({
      flashSaleItemId: 10,
      salePrice: 900_000,
      startsAt: END + 1000,
      endsAt: END + 5000,
    });
    expect(
      cardPrices(
        [
          { ...n75, offer: later },
          { ...n75, offer: offer() },
        ],
        DURING,
      )?.flash,
    ).toMatchObject({ price: 1_090_000, endsAt: END });
  });
});
