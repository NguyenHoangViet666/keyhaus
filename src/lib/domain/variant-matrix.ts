/** Variants out of option lists (PLAN Phase 8). Pure functions. */

export type OptionGroup = { name: string; values: ReadonlyArray<string> };

export type VariantCombination = {
  /** "Gateron Yellow / Trắng": the values in the order of the groups. */
  name: string;
  options: Record<string, string>;
};

/** Most options per product and variants per generation. */
export const MAX_OPTION_GROUPS = 3;
export const MAX_VARIANTS = 100;

const SEPARATOR = " / ";

/** Name of a variant: storefront pickers read the option order from it. */
export const variantName = (values: ReadonlyArray<string>): string =>
  values.join(SEPARATOR);

/** Same options, whatever the key order. */
export const optionsKey = (options: Readonly<Record<string, string>>): string =>
  JSON.stringify(
    Object.entries(options)
      .map(([key, value]) => [key.toLowerCase(), value.toLowerCase()])
      .sort(),
  );

/** Which options a variant has; the same for all variants of a product. */
export const optionNamesKey = (
  options: Readonly<Record<string, string>>,
): string =>
  JSON.stringify(
    Object.keys(options)
      .map((name) => name.toLowerCase())
      .sort(),
  );

/**
 * 3 switches x 2 colours = 6 variants, the last group varying fastest. Empty
 * groups are skipped, a value typed twice counts once.
 */
export function variantMatrix(
  groups: ReadonlyArray<OptionGroup>,
): VariantCombination[] {
  const filled = groups
    .map(({ name, values }) => {
      const seen = new Set<string>();
      return {
        name: name.trim(),
        values: values
          .map((value) => value.trim())
          .filter((value) => {
            const key = value.toLowerCase();
            if (value === "" || seen.has(key)) return false;
            seen.add(key);
            return true;
          }),
      };
    })
    .filter((group) => group.name !== "" && group.values.length > 0);
  if (filled.length === 0) return [];

  let rows: string[][] = [[]];
  for (const { values } of filled) {
    rows = rows.flatMap((row) => values.map((value) => [...row, value]));
  }
  return rows.map((row) => ({
    name: variantName(row),
    options: Object.fromEntries(
      filled.map((group, index) => [group.name, row[index] ?? ""]),
    ),
  }));
}

/** Combinations that do not exist yet. */
export function missingCombinations(
  groups: ReadonlyArray<OptionGroup>,
  existing: ReadonlyArray<{ options: Readonly<Record<string, string>> }>,
): VariantCombination[] {
  const known = new Set(existing.map((variant) => optionsKey(variant.options)));
  return variantMatrix(groups).filter(
    (combination) => !known.has(optionsKey(combination.options)),
  );
}

/** "NK75" with "Gateron Yellow" and "Trắng" -> "NK75-GY-TRANG". */
export function suggestSku(
  base: string,
  values: ReadonlyArray<string>,
  slugify: (text: string) => string,
): string {
  const short = (value: string) => {
    const words = slugify(value).split("-").filter(Boolean);
    return words.length > 1
      ? words.map((word) => (/^\d+$/.test(word) ? word : word[0])).join("")
      : (words[0] ?? "").slice(0, 6);
  };
  return [base, ...values.map(short)]
    .filter((part) => part !== "")
    .join("-")
    .toUpperCase()
    .slice(0, 64);
}
