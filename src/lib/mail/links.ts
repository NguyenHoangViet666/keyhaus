/**
 * Links found in a mail body, for the dev mailbox (so a reset link can be
 * opened without rendering the HTML). Pure.
 */

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};

/** Unique `http(s)` hrefs in document order, HTML entities decoded. */
export function extractLinks(html: string): string[] {
  const links: string[] = [];
  for (const match of html.matchAll(/href\s*=\s*"([^"]*)"/gi)) {
    const raw = match[1] ?? "";
    const href = raw.replace(
      /&(?:amp|lt|gt|quot|#39);/g,
      (entity) => ENTITIES[entity] ?? entity,
    );
    if (/^https?:\/\//i.test(href) && !links.includes(href)) links.push(href);
  }
  return links;
}
