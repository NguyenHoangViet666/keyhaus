import { describe, expect, it } from "vitest";

import { priceUnderFlashSale } from "@/lib/domain/flash-sale";

describe("priceUnderFlashSale", () => {
  it("lets any price through without a flash sale", () => {
    expect(priceUnderFlashSale(1, undefined)).toBeNull();
  });
  it("asks for more than the flash-sale price", () => {
    expect(priceUnderFlashSale(1_000_001, 1_000_000)).toBeNull();
    expect(priceUnderFlashSale(1_000_000, 1_000_000)).toMatch(/flash sale/);
    expect(priceUnderFlashSale(900_000, 1_000_000)).toMatch(/1\.000\.000/);
  });
});
