import { describe, expect, it } from "vitest";

import {
  buildSearchText,
  normalize,
  searchTerms,
  slugify,
  toBooleanModeQuery,
} from "@/lib/domain/text";

describe("normalize (PLAN 6.12)", () => {
  it("lowercases, strips diacritics and maps đ to d", () => {
    expect(normalize("Bàn phím Cơ")).toBe("ban phim co");
    expect(normalize("Đắk Lắk")).toBe("dak lak");
    expect(normalize("ĐƯỜNG Đỗ")).toBe("duong do");
    expect(normalize("Hưng Yên, Thừa Thiên–Huế")).toBe(
      "hung yen, thua thien–hue",
    );
  });

  it("treats precomposed (NFC) and decomposed (NFD) input the same", () => {
    const nfc = "Phường Hoàn Kiếm".normalize("NFC");
    const nfd = "Phường Hoàn Kiếm".normalize("NFD");
    expect(nfc).not.toBe(nfd);
    expect(normalize(nfc)).toBe(normalize(nfd));
    expect(normalize(nfd)).toBe("phuong hoan kiem");
  });

  it("collapses and trims whitespace", () => {
    expect(normalize("  Bàn \t phím\n 75%  ")).toBe("ban phim 75%");
    expect(normalize("")).toBe("");
  });

  it("is idempotent", () => {
    const once = normalize("Kê tay gỗ óc chó – Slate & Co.");
    expect(normalize(once)).toBe(once);
  });
});

describe("slugify", () => {
  it("keeps only a-z0-9 joined by single dashes", () => {
    expect(slugify("Bàn phím 75%")).toBe("ban-phim-75");
    expect(slugify("Slate & Co.")).toBe("slate-co");
    expect(slugify("  --Cáp xoắn USB-C (1.5m)--  ")).toBe(
      "cap-xoan-usb-c-1-5m",
    );
    expect(slugify("Đồ dùng hằng ngày")).toBe("do-dung-hang-ngay");
  });

  it("returns an empty slug when nothing is left", () => {
    expect(slugify("!!! ???")).toBe("");
  });

  it("cuts at maxLength without a trailing dash", () => {
    expect(slugify("ban phim co", 9)).toBe("ban-phim");
    expect(slugify("a".repeat(300))).toHaveLength(191);
  });
});

describe("buildSearchText", () => {
  it("normalizes every part and keeps the first occurrence of each word", () => {
    expect(
      buildSearchText([
        "Nordkey N75",
        "Bàn phím 75% Nordkey",
        null,
        undefined,
        "",
        "Gateron Yellow Pro",
      ]),
    ).toBe("nordkey n75 ban phim 75% gateron yellow pro");
  });

  it("returns an empty string when there is nothing to index", () => {
    expect(buildSearchText([])).toBe("");
    expect(buildSearchText([null, "   "])).toBe("");
  });
});

describe("searchTerms / toBooleanModeQuery", () => {
  it("drops punctuation and accents", () => {
    expect(searchTerms("Bàn phím 75%!")).toEqual(["ban", "phim", "75"]);
    expect(searchTerms("kê-tay/gỗ")).toEqual(["ke", "tay", "go"]);
  });

  it("caps the number of words", () => {
    expect(searchTerms("a b c d e f g h i j")).toHaveLength(8);
    expect(searchTerms("a b c", 2)).toEqual(["a", "b"]);
  });

  it("builds a prefix query with no MySQL boolean operators from the user", () => {
    expect(toBooleanModeQuery("Bàn PHÍM")).toBe("ban* phim*");
    expect(toBooleanModeQuery('+switch -"red" (gateron)* ~x <y> @2')).toBe(
      "switch* red* gateron* x* y* 2*",
    );
    expect(toBooleanModeQuery("  !!! ")).toBe("");
  });
});
