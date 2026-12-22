import { describe, expect, it } from "vitest";

import { compareSpecs, isDifferent } from "@/lib/domain/compare";
import { highlightSegments } from "@/lib/domain/highlight";
import { parseInline, parseMarkdown, safeHref } from "@/lib/domain/markdown";
import { publicName } from "@/lib/domain/people";
import {
  parseStoredIds,
  pushRecent,
  toggleLimited,
} from "@/lib/ui/stored-list";

const marked = (text: string, query: string) =>
  highlightSegments(text, query)
    .map((part) => (part.match ? `[${part.text}]` : part.text))
    .join("");

describe("highlightSegments", () => {
  it("matches without accents and keeps the original letters", () => {
    expect(marked("Bàn phím Nordkey N75", "ban phim")).toBe(
      "[Bàn] [phím] Nordkey N75",
    );
    expect(marked("Đế lót chuột", "de lot")).toBe("[Đế] [lót] chuột");
  });

  it("marks prefixes, and numbers inside a model name", () => {
    expect(marked("Keycap Nordkey", "key")).toBe("[Key]cap Nordkey");
    expect(marked("Nordkey N75", "75")).toBe("Nordkey N[75]");
  });

  it("handles decomposed input and an empty query", () => {
    expect(marked("Bàn phím".normalize("NFD"), "ban")).toBe("[Bàn] phím");
    expect(marked("Bàn phím", "  ")).toBe("Bàn phím");
  });
});

describe("parseMarkdown", () => {
  it("parses paragraphs, bold labels and lists like the seed uses", () => {
    expect(
      parseMarkdown(
        "Mở đầu\ntiếp dòng.\n\n**Switch có sẵn**\n\n- **Yellow**: êm.\n- Brown",
      ),
    ).toEqual([
      {
        type: "paragraph",
        children: [{ type: "text", text: "Mở đầu tiếp dòng." }],
      },
      {
        type: "paragraph",
        children: [
          {
            type: "strong",
            children: [{ type: "text", text: "Switch có sẵn" }],
          },
        ],
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            { type: "strong", children: [{ type: "text", text: "Yellow" }] },
            { type: "text", text: ": êm." },
          ],
          [{ type: "text", text: "Brown" }],
        ],
      },
    ]);
  });

  it("starts headings at h2 and supports ordered lists", () => {
    const blocks = parseMarkdown("# Lớn\n### Nhỏ\n1. một\n2) hai");
    expect(blocks.map((block) => block.type)).toEqual([
      "heading",
      "heading",
      "list",
    ]);
    expect(blocks[0]).toMatchObject({ level: 2 });
    expect(blocks[1]).toMatchObject({ level: 3 });
    expect(blocks[2]).toMatchObject({ ordered: true });
  });

  it("keeps raw HTML as plain text (PLAN 13)", () => {
    const source = '<img src=x onerror="alert(1)"><script>alert(1)</script>';
    expect(parseMarkdown(source)).toEqual([
      { type: "paragraph", children: [{ type: "text", text: source }] },
    ]);
  });

  it("drops links that could run code or leave the site by accident", () => {
    for (const href of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,x",
      "//evil.example",
      "/\\evil.example",
    ]) {
      expect(safeHref(href)).toBeNull();
    }
    expect(safeHref("/c/ban-phim?sort=rating")).toBe("/c/ban-phim?sort=rating");
    expect(safeHref("https://example.com/a")).toBe("https://example.com/a");
    expect(parseInline("xem [ở đây](javascript:x) nhé")).toEqual([
      { type: "text", text: "xem " },
      { type: "text", text: "ở đây" },
      { type: "text", text: " nhé" },
    ]);
  });

  it("copes with unbalanced markers and long input", () => {
    expect(parseInline("2 * 3 = 6 và **dở")).toEqual([
      { type: "text", text: "2 * 3 = 6 và **dở" },
    ]);
    const started = performance.now();
    parseInline("*a".repeat(20_000));
    parseInline("[a](".repeat(5_000));
    expect(performance.now() - started).toBeLessThan(2_000);
  });
});

describe("compareSpecs", () => {
  it("merges rows and flags the ones that differ", () => {
    const [chung, vo] = compareSpecs([
      [
        { group: "Chung", label: "Layout", value: "75%" },
        { group: "Chung", label: "Tương thích", value: "Windows" },
        { group: "Vỏ", label: "Chất liệu", value: "Nhôm" },
      ],
      [
        { group: "Chung", label: "Layout", value: "TKL" },
        { group: "Chung", label: "Tương thích", value: "windows " },
      ],
    ]);
    expect(chung?.rows).toEqual([
      { label: "Layout", values: ["75%", "TKL"], different: true },
      {
        label: "Tương thích",
        values: ["Windows", "windows "],
        different: false,
      },
    ]);
    expect(vo?.rows[0]).toEqual({
      label: "Chất liệu",
      values: ["Nhôm", null],
      different: true,
    });
  });

  it("never flags a single product", () => {
    expect(isDifferent(["a"])).toBe(false);
  });
});

describe("publicName", () => {
  it("shows the given name and one initial", () => {
    expect(publicName("Nguyễn Thu Trang")).toBe("Trang N.");
    expect(publicName("Đỗ  An ")).toBe("An Đ.");
    expect(publicName("Trang")).toBe("Trang");
    expect(publicName("  ")).toBe("Khách hàng");
  });
});

describe("lists in localStorage", () => {
  it("treats anything malformed as empty", () => {
    expect(parseStoredIds(null, 3)).toEqual([]);
    expect(parseStoredIds("{", 3)).toEqual([]);
    expect(parseStoredIds('{"a":1}', 3)).toEqual([]);
    expect(parseStoredIds('[1,"2",-3,1,4,5,6]', 3)).toEqual([1, 4, 5]);
  });

  it("keeps the 12 most recent products, newest first", () => {
    const twelve = Array.from({ length: 12 }, (_, i) => i + 1);
    expect(pushRecent(twelve, 5)[0]).toBe(5);
    expect(pushRecent(twelve, 5)).toHaveLength(12);
    const next = pushRecent(twelve, 99);
    expect(next).toHaveLength(12);
    expect(next[0]).toBe(99);
    expect(next).not.toContain(12);
  });

  it("refuses a 4th product in the comparison", () => {
    expect(toggleLimited([1, 2], 3, 3)).toEqual({
      ids: [1, 2, 3],
      outcome: "added",
    });
    expect(toggleLimited([1, 2, 3], 4, 3)).toEqual({
      ids: [1, 2, 3],
      outcome: "full",
    });
    expect(toggleLimited([1, 2, 3], 2, 3)).toEqual({
      ids: [1, 3],
      outcome: "removed",
    });
  });
});
