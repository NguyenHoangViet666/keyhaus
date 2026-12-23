import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  forgotPasswordAction,
  loginAction,
  resetPasswordAction,
} from "@/lib/actions/auth";
import { getCurrentUser } from "@/lib/auth/dal";
import {
  isPasswordResetTokenUsable,
  requestPasswordReset,
  resetPasswordWithToken,
} from "@/lib/auth/service";
import { SESSION_COOKIE } from "@/lib/auth/session-config";
import { hashToken } from "@/lib/auth/tokens";
import { getOutboxEmail, listOutboxEmails } from "@/lib/data/dev-mailbox";
import { closeDb, pool } from "@/lib/db/client";
import { extractLinks } from "@/lib/mail/links";

import {
  cookieJar,
  form,
  redirectOf,
  resetBrowsers,
  switchBrowser,
} from "./helpers/next-request";
import { query, resetTestDatabase, scalar } from "./helpers/test-db";
import { createTestUser, TEST_PASSWORD } from "./helpers/users";

vi.mock(
  "next/headers",
  async () => (await import("./helpers/next-request")).nextHeadersMock,
);
vi.mock(
  "next/navigation",
  async () => (await import("./helpers/next-request")).nextNavigationMock,
);
vi.mock(
  "next/cache",
  async () => (await import("./helpers/next-request")).nextCacheMock,
);

// PLAN 9 Phase 3 DoD: forgot password -> mail shows up in /dev/mailbox ->
// reset -> the old sessions are gone. PLAN 7.1: same message whether the
// email exists, link valid 30 minutes and only once; 3 links/hour (7.3).

const EMAIL = "khach@keyhaus.local";
const NEW_PASSWORD = "MatKhauMoi2026";
let userId: number;

beforeAll(async () => {
  await resetTestDatabase();
  userId = await createTestUser({ email: EMAIL, fullName: "Trần Thị Khách" });
});

// Browsers (cookie jars) persist across the steps of the flow below.
beforeAll(() => {
  resetBrowsers();
});

afterAll(async () => {
  await closeDb();
});

/** Reset token from the newest mail to `to`, read the way /dev/mailbox does. */
async function tokenFromMailbox(to: string): Promise<string> {
  const summary = (await listOutboxEmails()).find((mail) => mail.to === to);
  if (!summary) throw new Error(`no mail to ${to}`);
  const mail = await getOutboxEmail(summary.id);
  const link = extractLinks(mail!.html).find((href) =>
    href.includes("/reset-password"),
  );
  const token = link ? new URL(link).searchParams.get("token") : null;
  if (!token) throw new Error("no reset link in the mail");
  return token;
}

const sessionCount = () =>
  scalar("SELECT COUNT(*) FROM sessions WHERE user_id = ?", [userId]);

describe("forgot password -> dev mailbox -> reset", () => {
  let token: string;

  it("signs in on two devices first", async () => {
    switchBrowser("phone");
    await redirectOf(
      loginAction(null, form({ email: EMAIL, password: TEST_PASSWORD })),
    );
    switchBrowser("laptop");
    await redirectOf(
      loginAction(null, form({ email: EMAIL, password: TEST_PASSWORD })),
    );
    expect(await sessionCount()).toBe(2);
  });

  it("answers with the generic message and writes the mail to the outbox", async () => {
    const result = await forgotPasswordAction(
      null,
      form({ email: " Khach@KeyHaus.local " }),
    );
    expect(result).toEqual({
      ok: true,
      data: { email: EMAIL },
      message: `Nếu ${EMAIL} có tài khoản KeyHaus, thư đặt lại mật khẩu đã được gửi tới đó. Liên kết dùng được trong 30 phút.`,
    });

    const [mail] = await listOutboxEmails();
    expect(mail).toMatchObject({
      to: EMAIL,
      subject: "Đặt lại mật khẩu KeyHaus",
      status: "dev",
    });
    const full = await getOutboxEmail(mail!.id);
    expect(full?.text).toContain("Chào Trần Thị Khách,");
    expect(full?.sentAt).toBeNull();

    token = await tokenFromMailbox(EMAIL);
    expect(token).toHaveLength(43);
    const link = extractLinks(full!.html)[0]!;
    expect(link.startsWith("http://localhost:3000/reset-password?token=")).toBe(
      true,
    );

    // Only the hash is stored, valid for 30 minutes.
    const [row] = await query<{
      token_hash: string;
      expires_at: Date;
      created_at: Date;
    }>(
      "SELECT token_hash, expires_at, created_at FROM password_reset_tokens WHERE user_id = ?",
      [userId],
    );
    expect(row?.token_hash).toBe(hashToken(token));
    expect(row!.expires_at.getTime() - row!.created_at.getTime()).toBe(
      30 * 60_000,
    );
    expect(await isPasswordResetTokenUsable(token)).toBe(true);
  });

  it("gives exactly the same answer for an unknown email and sends nothing", async () => {
    const before = await scalar("SELECT COUNT(*) FROM outbox_emails");
    const result = await forgotPasswordAction(
      null,
      form({ email: "ai.do@example.com" }),
    );
    expect(result).toEqual({
      ok: true,
      data: { email: "ai.do@example.com" },
      message:
        "Nếu ai.do@example.com có tài khoản KeyHaus, thư đặt lại mật khẩu đã được gửi tới đó. Liên kết dùng được trong 30 phút.",
    });
    expect(await scalar("SELECT COUNT(*) FROM outbox_emails")).toBe(before);
  });

  it("rejects a weak new password without spending the link", async () => {
    const result = await resetPasswordAction(
      null,
      form({ token, password: "abc1" }),
    );
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { password: ["Mật khẩu cần ít nhất 8 ký tự"] },
    });
    expect(await isPasswordResetTokenUsable(token)).toBe(true);
  });

  it("sets the new password, ends every session and sends the user to log in", async () => {
    switchBrowser("laptop");
    expect(cookieJar().get(SESSION_COOKIE)).toBeDefined();
    expect(
      await redirectOf(
        resetPasswordAction(null, form({ token, password: NEW_PASSWORD })),
      ),
    ).toBe("/login?reset=1");
    expect(await sessionCount()).toBe(0);
    expect(cookieJar().get(SESSION_COOKIE)).toBeUndefined();

    // The phone still has its old cookie, but the session behind it is gone.
    switchBrowser("phone");
    expect(cookieJar().get(SESSION_COOKIE)).toBeDefined();
    expect(await getCurrentUser()).toBeNull();
  });

  it("only the new password works now", async () => {
    switchBrowser("desktop");
    const old = await loginAction(
      null,
      form({ email: EMAIL, password: TEST_PASSWORD }),
    );
    expect(old && !old.ok && old.error).toBe("Email hoặc mật khẩu không đúng.");
    expect(
      await redirectOf(
        loginAction(null, form({ email: EMAIL, password: NEW_PASSWORD })),
      ),
    ).toBe("/account");
  });

  it("the link cannot be used twice", async () => {
    expect(await isPasswordResetTokenUsable(token)).toBe(false);
    const again = await resetPasswordAction(
      null,
      form({ token, password: "LanThuHai22" }),
    );
    expect(again).toEqual({
      ok: false,
      error:
        "Liên kết đặt lại mật khẩu đã hết hạn hoặc đã được dùng. Gửi yêu cầu mới để nhận liên kết khác.",
    });
    const garbage = await resetPasswordAction(
      null,
      form({ token: "abc", password: "LanThuHai22" }),
    );
    expect(garbage && !garbage.ok && garbage.error).toMatch(
      /hết hạn hoặc đã được dùng/,
    );
  });
});

describe("reset link rules", () => {
  beforeEach(async () => {
    await pool.query("DELETE FROM password_reset_tokens");
  });

  it("expires after 30 minutes", async () => {
    const issuedAt = new Date(Date.now() - 31 * 60_000);
    expect(await requestPasswordReset(EMAIL, issuedAt)).toBe("sent");
    const token = await tokenFromMailbox(EMAIL);
    expect(await isPasswordResetTokenUsable(token)).toBe(false);
    expect(await resetPasswordWithToken(token, "ConHan2026x")).toEqual({
      ok: false,
      reason: "invalid_token",
    });
    // 29 minutes is still fine.
    expect(
      await isPasswordResetTokenUsable(
        token,
        new Date(issuedAt.getTime() + 29 * 60_000),
      ),
    ).toBe(true);
  });

  it("a newer link cancels the older ones", async () => {
    await requestPasswordReset(EMAIL);
    const first = await tokenFromMailbox(EMAIL);
    await requestPasswordReset(EMAIL);
    const second = await tokenFromMailbox(EMAIL);
    expect(second).not.toBe(first);
    expect(await isPasswordResetTokenUsable(first)).toBe(false);
    expect(await isPasswordResetTokenUsable(second)).toBe(true);
  });

  it("sends at most 3 links per hour per account, silently", async () => {
    const before = await scalar("SELECT COUNT(*) FROM outbox_emails");
    expect(await requestPasswordReset(EMAIL)).toBe("sent");
    expect(await requestPasswordReset(EMAIL)).toBe("sent");
    expect(await requestPasswordReset(EMAIL)).toBe("sent");
    expect(await requestPasswordReset(EMAIL)).toBe("rate_limited");
    expect(await scalar("SELECT COUNT(*) FROM outbox_emails")).toBe(before + 3);
    // The page still shows the generic message.
    const result = await forgotPasswordAction(null, form({ email: EMAIL }));
    expect(result?.ok).toBe(true);
    // An hour later it works again.
    await pool.query(
      "UPDATE password_reset_tokens SET created_at = created_at - INTERVAL 61 MINUTE",
    );
    expect(await requestPasswordReset(EMAIL)).toBe("sent");
  });

  it("sends 3 links, not 10, when 10 requests arrive together", async () => {
    await pool.query("DELETE FROM password_reset_tokens");
    const before = await scalar("SELECT COUNT(*) FROM outbox_emails");
    const outcomes = await Promise.all(
      Array.from({ length: 10 }, () => requestPasswordReset(EMAIL)),
    );
    expect(outcomes.filter((outcome) => outcome === "sent")).toHaveLength(3);
    expect(
      outcomes.filter((outcome) => outcome === "rate_limited"),
    ).toHaveLength(7);
    expect(await scalar("SELECT COUNT(*) FROM outbox_emails")).toBe(before + 3);
    // Only the newest of them works.
    expect(
      await scalar(
        "SELECT COUNT(*) FROM password_reset_tokens WHERE used_at IS NULL",
      ),
    ).toBe(1);
    await pool.query("DELETE FROM password_reset_tokens");
  });

  it("two concurrent uses of one link: exactly one wins", async () => {
    await requestPasswordReset(EMAIL);
    const token = await tokenFromMailbox(EMAIL);
    const results = await Promise.all([
      resetPasswordWithToken(token, "SongSong111"),
      resetPasswordWithToken(token, "SongSong222"),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it("does not mail locked accounts", async () => {
    await createTestUser({ email: "bikhoa@example.com", locked: true });
    expect(await requestPasswordReset("bikhoa@example.com")).toBe("locked");
  });
});
