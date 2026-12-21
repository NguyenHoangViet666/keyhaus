import { describe, expect, it } from "vitest";

import { formatDateTimeVN, formatDateVN } from "@/lib/domain/datetime";
import { escapeHtml, renderEmail } from "@/lib/mail/layout";
import { extractLinks } from "@/lib/mail/links";
import { passwordResetEmail } from "@/lib/mail/templates";

describe("escapeHtml", () => {
  it("escapes the five HTML specials", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;",
    );
  });
});

describe("renderEmail", () => {
  it("escapes user text and keeps a text part with the link", () => {
    const { html, text } = renderEmail({
      preheader: "p",
      heading: "Tiêu đề",
      paragraphs: ["Chào <script>alert(1)</script>"],
      action: { label: "Mở", url: "http://localhost:3000/a?x=1&y=2" },
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('href="http://localhost:3000/a?x=1&amp;y=2"');
    expect(text).toContain("Mở: http://localhost:3000/a?x=1&y=2");
  });
});

describe("passwordResetEmail", () => {
  it("names the person, the link and the Vietnam-time deadline", () => {
    const mail = passwordResetEmail({
      fullName: "Trần Thị Khách",
      resetUrl: "http://localhost:3000/reset-password?token=abc",
      expiresAt: new Date("2026-12-21T03:30:00Z"),
    });
    expect(mail.subject).toBe("Đặt lại mật khẩu KeyHaus");
    expect(mail.text).toContain("Chào Trần Thị Khách,");
    expect(mail.text).toContain("10:30 21/12/2026");
    expect(extractLinks(mail.html)).toEqual([
      "http://localhost:3000/reset-password?token=abc",
    ]);
  });
});

describe("extractLinks", () => {
  it("returns unique http(s) links with entities decoded", () => {
    const html = `<a href="https://a.vn/x?a=1&amp;b=2">1</a><a href="mailto:x@y.z">2</a>
      <a href="https://a.vn/x?a=1&amp;b=2">3</a><a HREF = "http://b.vn">4</a>`;
    expect(extractLinks(html)).toEqual([
      "https://a.vn/x?a=1&b=2",
      "http://b.vn",
    ]);
  });
});

describe("Vietnam time formatting", () => {
  it("shifts UTC to UTC+7", () => {
    expect(formatDateTimeVN(new Date("2026-12-19T07:05:00Z"))).toBe(
      "14:05 19/12/2026",
    );
    expect(formatDateTimeVN(new Date("2026-12-31T17:00:00Z"))).toBe(
      "00:00 01/01/2027",
    );
    expect(formatDateVN(new Date("2026-12-19T20:00:00Z"))).toBe("20/12/2026");
  });
});
