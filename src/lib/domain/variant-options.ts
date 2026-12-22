/**
 * Variant picker rules (PLAN Phase 4: "chọn option nào thì disable option
 * không còn tổ hợp hợp lệ"). Pure functions over the variants on sale.
 *
 * Groups are hierarchical: "Switch" comes before "Màu", so a colour is
 * available when some variant has the chosen switch AND that colour. The
 * first group is never blocked, which guarantees every variant stays
 * reachable (with a flat rule, {A,1} and {B,2} would lock each other out).
 */

export type OptionVariant = {
  sku: string;
  name: string;
  options: Readonly<Record<string, string>>;
  inStock: boolean;
};

export type OptionGroup = { name: string; values: string[] };

export type OptionState = {
  value: string;
  selected: boolean;
  /** A variant exists for the groups chosen before this one plus this value. */
  available: boolean;
  /** The variant this value leads to is sold out (still selectable). */
  soldOut: boolean;
};

/**
 * Option groups in display order. MySQL sorts JSON keys by length, so the
 * order the shop typed is lost; the variant name ("Gateron Yellow / Trắng")
 * still has it. Values keep the order in which variants list them.
 */
export function optionGroups(
  variants: ReadonlyArray<OptionVariant>,
): OptionGroup[] {
  const groups = new Map<string, string[]>();
  const rank = new Map<string, number>();
  for (const variant of variants) {
    for (const [name, value] of Object.entries(variant.options)) {
      const values = groups.get(name);
      if (!values) groups.set(name, [value]);
      else if (!values.includes(value)) values.push(value);

      const position = variant.name.indexOf(value);
      const place = position === -1 ? Number.MAX_SAFE_INTEGER : position;
      rank.set(name, Math.min(rank.get(name) ?? place, place));
    }
  }
  return [...groups.entries()]
    .map(([name, values]) => ({ name, values }))
    .sort((a, b) => (rank.get(a.name) ?? 0) - (rank.get(b.name) ?? 0));
}

/** First variant in stock, or simply the first one when all are sold out. */
export function defaultVariant<T extends OptionVariant>(
  variants: ReadonlyArray<T>,
): T | null {
  return variants.find((variant) => variant.inStock) ?? variants[0] ?? null;
}

/** Variant named by `?v=SKU`, falling back to the default one. */
export function variantFromSku<T extends OptionVariant>(
  variants: ReadonlyArray<T>,
  sku: string | null | undefined,
): T | null {
  const wanted = sku?.trim().toUpperCase();
  const found = wanted
    ? variants.find((variant) => variant.sku.toUpperCase() === wanted)
    : undefined;
  return found ?? defaultVariant(variants);
}

const matches = (
  variant: OptionVariant,
  groups: ReadonlyArray<OptionGroup>,
  selection: Readonly<Record<string, string>>,
): boolean =>
  groups.every(
    (group) => variant.options[group.name] === selection[group.name],
  );

/** The variant with exactly these choices, one per group; null if none has. */
export function variantFromChoices<T extends OptionVariant>(
  variants: ReadonlyArray<T>,
  groups: ReadonlyArray<OptionGroup>,
  choices: Readonly<Record<string, string>>,
): T | null {
  return variants.find((variant) => matches(variant, groups, choices)) ?? null;
}

/**
 * Variant reached by choosing `value` in `groupName` while `current` is
 * selected: earlier groups are kept, later groups are kept when they still
 * make a real variant, otherwise the first match (in stock first) is used.
 * Returns null when the value is not available at all.
 */
export function selectOption<T extends OptionVariant>(
  variants: ReadonlyArray<T>,
  groups: ReadonlyArray<OptionGroup>,
  current: T,
  groupName: string,
  value: string,
): T | null {
  const index = groups.findIndex((group) => group.name === groupName);
  if (index === -1) return null;

  const wanted = { ...current.options, [groupName]: value };
  let candidates = variants.filter((variant) =>
    matches(variant, groups.slice(0, index + 1), wanted),
  );
  for (const group of groups.slice(index + 1)) {
    const kept = candidates.filter(
      (variant) => variant.options[group.name] === wanted[group.name],
    );
    if (kept.length > 0) candidates = kept;
  }
  return defaultVariant(candidates);
}

/** State of every value of every group for the current selection. */
export function optionStates<T extends OptionVariant>(
  variants: ReadonlyArray<T>,
  groups: ReadonlyArray<OptionGroup>,
  current: T,
): Array<{ name: string; values: OptionState[] }> {
  return groups.map((group) => ({
    name: group.name,
    values: group.values.map((value) => {
      const target = selectOption(variants, groups, current, group.name, value);
      return {
        value,
        selected: current.options[group.name] === value,
        available: target !== null,
        soldOut: target !== null && !target.inStock,
      };
    }),
  }));
}
