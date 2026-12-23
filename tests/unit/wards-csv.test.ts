import { describe, expect, it } from "vitest";

import { parseWardsCsv } from "@/lib/geo/wards-csv";

describe("parseWardsCsv (PLAN 6.8)", () => {
  it("parses rows, normalising codes, Unicode and whitespace", () => {
    const decomposed = "Phường Hoàn Kiếm".normalize("NFD");
    const result = parseWardsCsv(
      `\uFEFFProvince_Code , Name,extra\nHN,Phường Ba Đình,x\n hy ,  Xã   Văn Giang ,\nHN,${decomposed},\n\n`,
    );
    expect(result).toEqual({
      ok: true,
      duplicates: 0,
      rows: [
        { provinceCode: "HN", name: "Phường Ba Đình" },
        { provinceCode: "HY", name: "Xã Văn Giang" },
        { provinceCode: "HN", name: "Phường Hoàn Kiếm".normalize("NFC") },
      ],
    });
  });

  it("drops duplicate rows inside the file and counts them", () => {
    const result = parseWardsCsv(
      "province_code,name\nHN,Phường Ba Đình\nhn,phường ba đình\nHP,Phường Ba Đình\n",
    );
    expect(result).toEqual({
      ok: true,
      duplicates: 1,
      rows: [
        { provinceCode: "HN", name: "Phường Ba Đình" },
        { provinceCode: "HP", name: "Phường Ba Đình" },
      ],
    });
  });

  it("rejects the whole file with one error per bad line", () => {
    const result = parseWardsCsv(
      `province_code,name\nHN,Phường Ba Đình\nXX,Phường Lạ\nHY,\nHCM,${"a".repeat(121)}\n`,
    );
    expect(result).toEqual({
      ok: false,
      errors: [
        'Dòng 3: mã tỉnh/thành "XX" không hợp lệ.',
        "Dòng 4: thiếu tên xã/phường.",
        "Dòng 5: tên xã/phường dài quá 120 ký tự.",
      ],
    });
  });

  it("counts blank lines when reporting line numbers", () => {
    const result = parseWardsCsv(
      "province_code,name\nHN,Phường Ba Đình\n\n   \nXX,Phường Lạ\n",
    );
    expect(result).toEqual({
      ok: false,
      errors: ['Dòng 5: mã tỉnh/thành "XX" không hợp lệ.'],
    });
  });

  it("reports malformed CSV lines", () => {
    const result = parseWardsCsv(
      'province_code,name\nHN,Phường Ba Đình\nHN,"Phường\n',
    );
    expect(result.ok).toBe(false);
  });

  it("requires the header row", () => {
    expect(parseWardsCsv("HN,Phường Ba Đình\n")).toEqual({
      ok: false,
      errors: ['Thiếu cột: file cần có dòng tiêu đề "province_code,name".'],
    });
  });

  it("accepts an empty list", () => {
    expect(parseWardsCsv("province_code,name\n")).toEqual({
      ok: true,
      rows: [],
      duplicates: 0,
    });
  });
});
