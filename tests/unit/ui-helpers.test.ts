import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { cn } from "@/lib/cn";
import {
  clampPage,
  pageHref,
  paginationRange,
  parsePageParam,
} from "@/lib/ui/pagination";
import { clampQuantity, parseQuantity } from "@/lib/ui/quantity";

describe("shadows (PLAN 10.2)", () => {
  it("are for dialogs and drawers only", () => {
    const root = path.join(import.meta.dirname, "../../src");
    const withShadow = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx"))
      .filter((file) =>
        /\bshadow-[a-z]/.test(readFileSync(path.join(root, file), "utf8")),
      )
      .map((file) => path.basename(file));
    expect(withShadow.sort()).toEqual(["dialog.tsx", "drawer.tsx"]);
  });
});

describe("paginationRange", () => {
  it("lists every page when they fit", () => {
    expect(paginationRange(1, 1)).toEqual([1]);
    expect(paginationRange(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("returns nothing for zero or invalid totals", () => {
    expect(paginationRange(1, 0)).toEqual([]);
    expect(paginationRange(1, Number.NaN)).toEqual([]);
  });

  it("keeps a fixed width near the start, middle and end", () => {
    expect(paginationRange(1, 10)).toEqual([1, 2, 3, 4, 5, "ellipsis-end", 10]);
    expect(paginationRange(4, 10)).toEqual([1, 2, 3, 4, 5, "ellipsis-end", 10]);
    expect(paginationRange(5, 10)).toEqual([
      1,
      "ellipsis-start",
      4,
      5,
      6,
      "ellipsis-end",
      10,
    ]);
    expect(paginationRange(7, 10)).toEqual([
      1,
      "ellipsis-start",
      6,
      7,
      8,
      9,
      10,
    ]);
    expect(paginationRange(10, 10)).toEqual([
      1,
      "ellipsis-start",
      6,
      7,
      8,
      9,
      10,
    ]);
  });

  it("never hides a single page behind an ellipsis", () => {
    for (let total = 1; total <= 30; total++) {
      for (let current = 1; current <= total; current++) {
        const items = paginationRange(current, total);
        const numbers = items.filter((i): i is number => typeof i === "number");
        expect(numbers).toContain(current);
        expect(numbers[0]).toBe(1);
        expect(numbers.at(-1)).toBe(total);
        items.forEach((item, index) => {
          if (typeof item === "number") return;
          const before = items[index - 1] as number;
          const after = items[index + 1] as number;
          expect(after - before).toBeGreaterThanOrEqual(3);
        });
      }
    }
  });

  it("supports wider sibling windows and clamps the current page", () => {
    expect(paginationRange(10, 20, 2)).toEqual([
      1,
      "ellipsis-start",
      8,
      9,
      10,
      11,
      12,
      "ellipsis-end",
      20,
    ]);
    expect(paginationRange(99, 5)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("clampPage / parsePageParam", () => {
  it("clamps to the available pages", () => {
    expect(clampPage(0, 5)).toBe(1);
    expect(clampPage(6, 5)).toBe(5);
    expect(clampPage(2.7, 5)).toBe(2);
    expect(clampPage(Number.NaN, 5)).toBe(1);
    expect(clampPage(3, 0)).toBe(1);
  });

  it("reads ?page= defensively", () => {
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam("3")).toBe(3);
    expect(parsePageParam(["4", "9"])).toBe(4);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-2")).toBe(1);
    expect(parsePageParam("2abc")).toBe(1);
    expect(parsePageParam("9999999")).toBe(1);
  });
});

describe("pageHref", () => {
  it("keeps other filters and sets the page", () => {
    expect(
      pageHref("/c/ban-phim", { brand: "akko", layout: "75%", page: "2" }, 3),
    ).toBe("/c/ban-phim?brand=akko&layout=75%25&page=3");
  });

  it("drops the parameter for page 1", () => {
    expect(pageHref("/c/ban-phim", { sort: "price_asc", page: "4" }, 1)).toBe(
      "/c/ban-phim?sort=price_asc",
    );
    expect(pageHref("/search", {}, 1)).toBe("/search");
  });

  it("keeps repeated parameters and accepts URLSearchParams", () => {
    expect(pageHref("/search", { brand: ["a", "b"], q: undefined }, 2)).toBe(
      "/search?brand=a&brand=b&page=2",
    );
    expect(
      pageHref(
        "/admin/orders",
        new URLSearchParams("status=pending&p=2"),
        5,
        "p",
      ),
    ).toBe("/admin/orders?status=pending&p=5");
  });
});

describe("clampQuantity / parseQuantity", () => {
  it("clamps between min and max", () => {
    expect(clampQuantity(0, 1, 10)).toBe(1);
    expect(clampQuantity(11, 1, 10)).toBe(10);
    expect(clampQuantity(4.9, 1, 10)).toBe(4);
    expect(clampQuantity(Number.NaN, 1, 10)).toBe(1);
    expect(clampQuantity(5, 1, 0)).toBe(1);
  });

  it("parses typed digits only", () => {
    expect(parseQuantity("3", 1, 1, 10)).toBe(3);
    expect(parseQuantity(" 12 ", 1, 1, 10)).toBe(10);
    expect(parseQuantity("", 2, 1, 10)).toBe(2);
    expect(parseQuantity("-3", 2, 1, 10)).toBe(2);
    expect(parseQuantity("1e3", 2, 1, 10)).toBe(2);
    expect(parseQuantity("0", 2, 1, 10)).toBe(1);
  });
});

describe("cn", () => {
  it("merges conditional classes and resolves Tailwind conflicts", () => {
    const hidden = false;
    expect(cn("px-2 py-1", hidden && "hidden", "px-4")).toBe("py-1 px-4");
  });

  it("treats KeyHaus colour tokens as colours, not font sizes", () => {
    expect(cn("text-sm text-ink", "text-signal-text")).toBe(
      "text-sm text-signal-text",
    );
    expect(cn("bg-paper", "bg-paper-2")).toBe("bg-paper-2");
  });
});
