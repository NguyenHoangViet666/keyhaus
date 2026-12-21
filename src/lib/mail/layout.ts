/**
 * Plain, table-free HTML for transactional mail, plus the matching text part.
 * Colours follow the paper/ink tokens (PLAN 10.2), inline because mail
 * clients drop <style>. Pure: no Next.js, no database.
 */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

export type EmailContent = {
  /** Inbox preview line. */
  preheader: string;
  heading: string;
  /** Plain-text paragraphs; escaped before going into the HTML. */
  paragraphs: string[];
  action?: { label: string; url: string };
  /** Small print under the action, e.g. "Nếu bạn không yêu cầu...". */
  footnotes?: string[];
};

export type RenderedEmail = { html: string; text: string };

const INK = "#151515";
const INK_2 = "#55524A";
const PAPER = "#F3F0E8";
const RULE = "#CFC9BA";
const SIGNAL = "#FF5A1F";

export function renderEmail(content: EmailContent): RenderedEmail {
  const paragraph = (text: string) =>
    `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:${INK}">${escapeHtml(text)}</p>`;
  const footnote = (text: string) =>
    `<p style="margin:0 0 8px;font-size:13px;line-height:20px;color:${INK_2}">${escapeHtml(text)}</p>`;

  const action = content.action
    ? `<p style="margin:24px 0">
  <a href="${escapeHtml(content.action.url)}" style="display:inline-block;padding:12px 20px;background:${SIGNAL};color:${INK};border:1px solid ${SIGNAL};border-radius:2px;font-weight:600;font-size:15px;text-decoration:none">${escapeHtml(content.action.label)}</a>
</p>
<p style="margin:0 0 16px;font-size:13px;line-height:20px;color:${INK_2};word-break:break-all">Nếu nút không bấm được, mở liên kết này: <a href="${escapeHtml(content.action.url)}" style="color:${INK}">${escapeHtml(content.action.url)}</a></p>`
    : "";

  const html = `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(content.heading)}</title></head>
<body style="margin:0;padding:0;background:${PAPER};font-family:Arial,Helvetica,sans-serif">
<span style="display:none;max-height:0;overflow:hidden">${escapeHtml(content.preheader)}</span>
<div style="max-width:560px;margin:0 auto;padding:32px 24px">
  <p style="margin:0 0 24px;font-size:18px;font-weight:700;color:${INK}">KeyHaus</p>
  <div style="border-top:1px solid ${INK};padding-top:24px">
    <h1 style="margin:0 0 16px;font-size:22px;line-height:28px;color:${INK}">${escapeHtml(content.heading)}</h1>
    ${content.paragraphs.map(paragraph).join("\n    ")}
    ${action}
  </div>
  <div style="border-top:1px solid ${RULE};margin-top:24px;padding-top:16px">
    ${(content.footnotes ?? []).map(footnote).join("\n    ")}
    <p style="margin:0;font-size:12px;line-height:18px;color:${INK_2}">KeyHaus · Bàn phím cơ và đồ setup bàn làm việc</p>
  </div>
</div>
</body>
</html>`;

  const text = [
    content.heading,
    "",
    ...content.paragraphs.flatMap((p) => [p, ""]),
    ...(content.action
      ? [`${content.action.label}: ${content.action.url}`, ""]
      : []),
    ...(content.footnotes ?? []).flatMap((p) => [p, ""]),
    "KeyHaus · Bàn phím cơ và đồ setup bàn làm việc",
  ].join("\n");

  return { html, text };
}
