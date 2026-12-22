/**
 * Tiny Markdown subset for product descriptions (PLAN 5.2, 13): paragraphs,
 * `##`/`###` headings, `-`/`1.` lists, **bold**, *italic*, `code` and links.
 *
 * It produces a tree, never HTML: `<script>` in the source is just text, and
 * links are kept only for http(s), mailto and same-site paths. Pure.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: Inline[] };

export type Block =
  | { type: "heading"; level: 2 | 3; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] };

/** Same-site path, http(s) or mailto; anything else (javascript:, //host) is dropped. */
export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (/^https?:\/\/[^\s]+$/i.test(href)) return href;
  if (/^mailto:[^\s]+$/i.test(href)) return href;
  if (/^\/(?![/\\])[^\s\\]*$/.test(href)) return href;
  return null;
}

/** Groups: 1 strong, 2 em, 3 code, 4 link label, 5 link target. */
const INLINE =
  /\*\*([^*]+(?:\*(?!\*)[^*]+)*)\*\*|\*([^*\s][^*]*)\*|`([^`]+)`|\[([^\]]+)\]\(([^()\s]+)\)/;

const MAX_DEPTH = 4;

export function parseInline(source: string, depth = 0): Inline[] {
  const nodes: Inline[] = [];
  const pushText = (text: string) => {
    if (text !== "") nodes.push({ type: "text", text });
  };
  let rest = source;
  while (rest !== "") {
    const match = depth < MAX_DEPTH ? INLINE.exec(rest) : null;
    if (!match) {
      pushText(rest);
      break;
    }
    pushText(rest.slice(0, match.index));
    rest = rest.slice(match.index + match[0].length);
    const [, strong, em, code, label = "", target = ""] = match;

    if (strong !== undefined) {
      nodes.push({ type: "strong", children: parseInline(strong, depth + 1) });
    } else if (em !== undefined) {
      nodes.push({ type: "em", children: parseInline(em, depth + 1) });
    } else if (code !== undefined) {
      nodes.push({ type: "code", text: code });
    } else {
      const href = safeHref(target);
      if (href === null) pushText(label);
      else {
        nodes.push({
          type: "link",
          href,
          children: parseInline(label, depth + 1),
        });
      }
    }
  }
  return nodes;
}

const BULLET = /^\s*[-*]\s+(.*)$/;
const NUMBERED = /^\s*\d{1,3}[.)]\s+(.*)$/;
const HEADING = /^(#{1,6})\s+(.*)$/;

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({
        type: "paragraph",
        children: parseInline(paragraph.join(" ")),
      });
      paragraph = [];
    }
    if (list) {
      blocks.push({
        type: "list",
        ordered: list.ordered,
        items: list.items.map((item) => parseInline(item)),
      });
      list = null;
    }
  };

  for (const line of source.replace(/\r\n?/g, "\n").split("\n")) {
    const text = line.trim();
    if (text === "") {
      flush();
      continue;
    }
    const heading = HEADING.exec(text);
    if (heading) {
      flush();
      blocks.push({
        type: "heading",
        // The page title is the h1, so descriptions start at h2/h3.
        level: (heading[1]?.length ?? 2) <= 2 ? 2 : 3,
        children: parseInline(heading[2] ?? ""),
      });
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    const item = bullet?.[1] ?? numbered?.[1];
    if (item !== undefined) {
      const ordered = numbered !== null;
      if (paragraph.length > 0 || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push(item);
      continue;
    }
    if (list) {
      // A wrapped list item continues on the next line.
      const last = list.items.length - 1;
      list.items[last] = `${list.items[last]} ${text}`;
      continue;
    }
    paragraph.push(text);
  }
  flush();
  return blocks;
}
