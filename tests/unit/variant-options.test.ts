import { describe, expect, it } from "vitest";

import {
  defaultVariant,
  optionGroups,
  optionStates,
  selectOption,
  variantFromChoices,
  variantFromSku,
  type OptionVariant,
} from "@/lib/domain/variant-options";

const make = (
  sku: string,
  switchName: string,
  color: string,
  inStock = true,
): OptionVariant => ({
  sku,
  name: `${switchName} / ${color}`,
  // MySQL returns JSON keys sorted by length: "Màu" before "Switch".
  options: { Màu: color, Switch: switchName },
  inStock,
});

// Nordkey N60 Air: Brown / Đen is not sold.
const n60 = [
  make("GYP-WH", "Yellow", "Trắng"),
  make("GYP-BK", "Yellow", "Đen"),
  make("GBR-WH", "Brown", "Trắng", false),
];
const groups = optionGroups(n60);
const bySku = (sku: string) => n60.find((variant) => variant.sku === sku)!;

const state = (current: OptionVariant, group: string, value: string) =>
  optionStates(n60, groups, current)
    .find((item) => item.name === group)!
    .values.find((item) => item.value === value)!;

describe("optionGroups", () => {
  it("restores the order of the variant name and lists values once", () => {
    expect(groups).toEqual([
      { name: "Switch", values: ["Yellow", "Brown"] },
      { name: "Màu", values: ["Trắng", "Đen"] },
    ]);
  });

  it("handles a single group", () => {
    expect(
      optionGroups([
        {
          sku: "a",
          name: "Gói 35 con",
          options: { Gói: "35 con" },
          inStock: true,
        },
        {
          sku: "b",
          name: "Gói 70 con",
          options: { Gói: "70 con" },
          inStock: true,
        },
      ]),
    ).toEqual([{ name: "Gói", values: ["35 con", "70 con"] }]);
  });
});

describe("defaultVariant / variantFromSku", () => {
  it("prefers the first variant in stock", () => {
    const soldOutFirst = [
      make("A", "Red", "Đen", false),
      make("B", "Red", "Trắng"),
    ];
    expect(defaultVariant(soldOutFirst)?.sku).toBe("B");
    expect(defaultVariant([make("A", "Red", "Đen", false)])?.sku).toBe("A");
    expect(defaultVariant([])).toBeNull();
  });

  it("reads ?v= without caring about case and ignores unknown SKUs", () => {
    expect(variantFromSku(n60, "gbr-wh")?.sku).toBe("GBR-WH");
    expect(variantFromSku(n60, "NOPE")?.sku).toBe("GYP-WH");
    expect(variantFromSku(n60, null)?.sku).toBe("GYP-WH");
  });
});

describe("optionStates", () => {
  it("disables a colour that has no variant with the chosen switch", () => {
    expect(state(bySku("GBR-WH"), "Màu", "Đen").available).toBe(false);
    expect(state(bySku("GYP-WH"), "Màu", "Đen").available).toBe(true);
  });

  it("marks the current selection", () => {
    expect(state(bySku("GYP-BK"), "Màu", "Đen").selected).toBe(true);
    expect(state(bySku("GYP-BK"), "Màu", "Trắng").selected).toBe(false);
  });

  it("keeps sold-out options selectable but flagged", () => {
    expect(state(bySku("GYP-WH"), "Switch", "Brown")).toEqual({
      value: "Brown",
      selected: false,
      available: true,
      soldOut: true,
    });
  });
});

describe("variantFromChoices", () => {
  it("finds every variant by its own options and nothing else", () => {
    for (const variant of n60) {
      expect(variantFromChoices(n60, groups, variant.options)).toBe(variant);
    }
    const [first] = n60;
    const [group] = groups;
    expect(
      variantFromChoices(n60, groups, {
        ...first!.options,
        [group!.name]: "Không có",
      }),
    ).toBeNull();
    expect(variantFromChoices(n60, groups, {})).toBeNull();
  });
});

describe("selectOption", () => {
  it("keeps the other option when the combination exists", () => {
    expect(selectOption(n60, groups, bySku("GYP-WH"), "Màu", "Đen")?.sku).toBe(
      "GYP-BK",
    );
  });

  it("moves to a real colour when the old one is not made for that switch", () => {
    expect(
      selectOption(n60, groups, bySku("GYP-BK"), "Switch", "Brown")?.sku,
    ).toBe("GBR-WH");
  });

  it("returns null for a combination that is not sold", () => {
    expect(selectOption(n60, groups, bySku("GBR-WH"), "Màu", "Đen")).toBeNull();
    expect(
      selectOption(n60, groups, bySku("GBR-WH"), "Layout", "75%"),
    ).toBeNull();
  });

  it("can reach every variant even when no two share an option", () => {
    const islands = [make("A1", "A", "1"), make("B2", "B", "2")];
    const islandGroups = optionGroups(islands);
    expect(
      selectOption(islands, islandGroups, islands[0]!, "Switch", "B")?.sku,
    ).toBe("B2");
  });

  it("falls back to a variant in stock when it has to pick for the customer", () => {
    const variants = [
      make("A1", "A", "1"),
      make("B2", "B", "2", false),
      make("B3", "B", "3"),
    ];
    expect(
      selectOption(
        variants,
        optionGroups(variants),
        variants[0]!,
        "Switch",
        "B",
      )?.sku,
    ).toBe("B3");
  });
});
