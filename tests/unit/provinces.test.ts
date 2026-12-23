import { describe, expect, it } from "vitest";

import {
  findProvince,
  getProvince,
  isProvinceCode,
  PROVINCE_CODES,
  PROVINCES,
  PROVINCES_FOR_SELECT,
  REGIONS,
} from "@/lib/geo/provinces";

describe("provinces (PLAN 6.8)", () => {
  it("lists the 34 province-level units: 6 cities and 28 provinces", () => {
    expect(PROVINCES).toHaveLength(34);
    expect(
      PROVINCES.filter((p) => p.kind === "city").map((p) => p.name),
    ).toEqual([
      "Hà Nội",
      "Huế",
      "Hải Phòng",
      "Đà Nẵng",
      "TP. Hồ Chí Minh",
      "Cần Thơ",
    ]);
    expect(PROVINCES.filter((p) => p.kind === "province")).toHaveLength(28);
  });

  it("has unique short codes that fit char(4) and unique names", () => {
    expect(new Set(PROVINCE_CODES).size).toBe(34);
    expect(new Set(PROVINCES.map((p) => p.name)).size).toBe(34);
    for (const code of PROVINCE_CODES) expect(code).toMatch(/^[A-Z]{2,4}$/);
  });

  it("splits the country into the shop's three shipping regions (PLAN 6.6)", () => {
    const count = (region: (typeof REGIONS)[number]) =>
      PROVINCES.filter((p) => p.region === region).length;
    expect([count("north"), count("central"), count("south")]).toEqual([
      18, 8, 8,
    ]);
    expect(getProvince("HT").region).toBe("north"); // Hà Tĩnh is the last northern one
    expect(getProvince("QT").region).toBe("central");
    expect(getProvince("LD").region).toBe("central");
    expect(getProvince("DNI").region).toBe("south");
  });

  it("knows the default warehouse province HY (Hưng Yên)", () => {
    expect(getProvince("HY")).toEqual({
      code: "HY",
      name: "Hưng Yên",
      kind: "province",
      region: "north",
    });
  });

  it("looks codes up case-insensitively, but isProvinceCode is exact", () => {
    expect(findProvince(" hcm ")?.name).toBe("TP. Hồ Chí Minh");
    expect(findProvince("XX")).toBeUndefined();
    expect(isProvinceCode("HCM")).toBe(true);
    expect(isProvinceCode("hcm")).toBe(false);
    expect(() => getProvince("XX")).toThrow("Unknown province code: XX");
  });

  it("orders the select list: cities first, then provinces, Vietnamese order", () => {
    expect(PROVINCES_FOR_SELECT).toHaveLength(34);
    const kinds = PROVINCES_FOR_SELECT.map((p) => p.kind);
    expect(kinds.lastIndexOf("city")).toBe(5);
    const provinces = PROVINCES_FOR_SELECT.slice(6).map((p) => p.name);
    expect(provinces[0]).toBe("An Giang");
    expect(provinces).toEqual(
      [...provinces].sort((a, b) => a.localeCompare(b, "vi")),
    );
  });
});
