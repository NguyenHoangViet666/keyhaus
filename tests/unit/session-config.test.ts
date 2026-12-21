import { describe, expect, it } from "vitest";

import {
  isWellFormedToken,
  PASSWORD_RESET_TTL_MS,
  SESSION_COOKIE,
  SESSION_RENEW_WITHIN_MS,
  SESSION_TTL_MS,
  sessionCookieOptions,
} from "@/lib/auth/session-config";
import { generateToken, hashToken } from "@/lib/auth/tokens";

const DAY = 86_400_000;

describe("session settings (PLAN 7.1)", () => {
  it("lives 30 days, renews below 15, reset links last 30 minutes", () => {
    expect(SESSION_COOKIE).toBe("kh_session");
    expect(SESSION_TTL_MS).toBe(30 * DAY);
    expect(SESSION_RENEW_WITHIN_MS).toBe(15 * DAY);
    expect(PASSWORD_RESET_TTL_MS).toBe(30 * 60_000);
  });

  it("cookie is httpOnly + lax, secure only in production", () => {
    expect(sessionCookieOptions("development")).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 3600,
    });
    expect(sessionCookieOptions("production").secure).toBe(true);
  });
});

describe("tokens", () => {
  it("are 32 random bytes in base64url", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).toHaveLength(43);
    expect(a).not.toBe(b);
    expect(isWellFormedToken(a)).toBe(true);
    expect(Buffer.from(a, "base64url")).toHaveLength(32);
  });

  it("are stored as a 64-char SHA-256", () => {
    const token = generateToken();
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toBe(hashToken(generateToken()));
  });

  it("shape check rejects anything else", () => {
    for (const value of [
      undefined,
      null,
      "",
      "a".repeat(42),
      "a".repeat(44),
      `${"a".repeat(42)}=`,
      `${"a".repeat(42)}/`,
    ]) {
      expect(isWellFormedToken(value)).toBe(false);
    }
  });
});
