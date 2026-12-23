/**
 * A slug that no row can have: slugs never contain "_". Its page is a 404.
 *
 * It always comes first in `generateStaticParams`, for two reasons:
 * - Cache Components need at least one entry, and an empty database (fresh
 *   clone, no seed) has none.
 * - Next.js fills the cache of the shared `/p/[slug]` shell with what the
 *   first entry read during the build. The first visit after `updateTag` is
 *   served from that shell, so a real product in this place would show its
 *   price and stock from build time once after every order.
 */
export const PLACEHOLDER_SLUG = "__none__";

export const slugParams = (
  slugs: ReadonlyArray<string>,
): Array<{ slug: string }> =>
  [PLACEHOLDER_SLUG, ...slugs].map((slug) => ({ slug }));
