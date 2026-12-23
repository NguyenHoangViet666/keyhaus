/**
 * Plain HTML for transactional mail, plus the matching text part. The only
 * table is the list of goods of an order.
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

/** All values are plain text, already formatted. */
export type EmailReceipt = {
  lines: { name: string; detail: string; amount: string }[];
  totals: { label: string; amount: string; strong?: boolean }[];
};

export type EmailContent = {
  /** Inbox preview line. */
  preheader: string;
  heading: string;
  /** Plain-text paragraphs; escaped before going into the HTML. */
  paragraphs: string[];
  /** Goods and amounts of an order. */
  receipt?: EmailReceipt;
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

const MONO = "font-family:Consolas,Menlo,monospace;white-space:nowrap";

function receiptHtml({ lines, totals }: EmailReceipt): string {
  const cell = `padding:10px 0;border-top:1px solid ${RULE};font-size:14px;line-height:20px;color:${INK};vertical-align:top`;
  const goods = lines.map(
    (line) => `<tr>
      <td style="${cell}">${escapeHtml(line.name)}<br><span style="font-size:13px;color:${INK_2}">${escapeHtml(line.detail)}</span></td>
      <td align="right" style="${cell};padding-left:16px;${MONO}">${escapeHtml(line.amount)}</td>
    </tr>`,
  );
  const sums = totals.map((row, index) => {
    const border =
      index === 0 || row.strong ? `border-top:1px solid ${INK};` : "";
    const weight = row.strong ? "font-weight:700;" : "";
    const style = `padding:6px 0;${border}${weight}font-size:14px;line-height:20px;color:${INK}`;
    return `<tr>
      <td style="${style}">${escapeHtml(row.label)}</td>
      <td align="right" style="${style};padding-left:16px;${MONO}">${escapeHtml(row.amount)}</td>
    </tr>`;
  });
  return `<table width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:8px 0 24px">
    ${[...goods, ...sums].join("\n    ")}
    </table>`;
}

const receiptText = ({ lines, totals }: EmailReceipt): string[] => [
  ...lines.map((line) => `- ${line.name} (${line.detail}): ${line.amount}`),
  "",
  ...totals.map((row) => `${row.label}: ${row.amount}`),
  "",
];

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
    ${content.receipt ? receiptHtml(content.receipt) : ""}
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
    ...(content.receipt ? receiptText(content.receipt) : []),
    ...(content.action
      ? [`${content.action.label}: ${content.action.url}`, ""]
      : []),
    ...(content.footnotes ?? []).flatMap((p) => [p, ""]),
    "KeyHaus · Bàn phím cơ và đồ setup bàn làm việc",
  ].join("\n");

  return { html, text };
}
