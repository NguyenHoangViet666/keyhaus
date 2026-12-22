/** Comparison table rules (PLAN 8.1 `/compare`). Pure functions. */

export const MAX_COMPARE = 3;

export type SpecEntry = { group: string; label: string; value: string };

export type CompareRow = {
  label: string;
  /** One cell per product; null when that product does not list the spec. */
  values: Array<string | null>;
  /** The products do not all say the same: highlighted in the table. */
  different: boolean;
};

export type CompareGroup = { name: string; rows: CompareRow[] };

const fold = (value: string | null) =>
  value === null ? null : value.trim().toLowerCase();

export function isDifferent(values: ReadonlyArray<string | null>): boolean {
  return new Set(values.map(fold)).size > 1;
}

/**
 * Merges the spec tables of the compared products. Groups and rows keep the
 * order of the first product that mentions them.
 */
export function compareSpecs(
  products: ReadonlyArray<ReadonlyArray<SpecEntry>>,
): CompareGroup[] {
  const groups = new Map<string, Map<string, Array<string | null>>>();
  products.forEach((specs, column) => {
    for (const { group, label, value } of specs) {
      let rows = groups.get(group);
      if (!rows) groups.set(group, (rows = new Map()));
      let values = rows.get(label);
      if (!values) {
        values = new Array<string | null>(products.length).fill(null);
        rows.set(label, values);
      }
      values[column] ??= value;
    }
  });
  return [...groups.entries()].map(([name, rows]) => ({
    name,
    rows: [...rows.entries()].map(([label, values]) => ({
      label,
      values,
      different: isDifferent(values),
    })),
  }));
}
