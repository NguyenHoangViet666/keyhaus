/**
 * `generateStaticParams` must return at least one entry with Cache
 * Components. An empty database (fresh clone, no seed) would fail the build,
 * so it gets a slug that no row can have: slugs never contain "_".
 */
export const PLACEHOLDER_SLUG = "__none__";

export const slugParams = (
  slugs: ReadonlyArray<string>,
): Array<{ slug: string }> =>
  (slugs.length > 0 ? slugs : [PLACEHOLDER_SLUG]).map((slug) => ({ slug }));
