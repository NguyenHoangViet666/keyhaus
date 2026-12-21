/**
 * Session constants shared by the DAL, the auth actions and `proxy.ts`
 * (PLAN 7.1). No Next.js or database imports: the proxy loads this too.
 */

const DAY = 24 * 60 * 60 * 1000;

export const SESSION_COOKIE = "kh_session";

/** A session (and its cookie) lives 30 days... */
export const SESSION_TTL_MS = 30 * DAY;
/** ...and is pushed back to 30 days once fewer than 15 remain (sliding). */
export const SESSION_RENEW_WITHIN_MS = 15 * DAY;

/** Password reset links work for 30 minutes, once. */
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

/** Tokens are 32 random bytes, base64url without padding: 43 characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Cheap shape check before any hashing or database lookup. */
export function isWellFormedToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}

export type SessionCookieOptions = {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  maxAge: number;
};

/** `httpOnly`, `sameSite=lax`, `secure` in production, 30 days (PLAN 7.1, 13). */
export function sessionCookieOptions(
  nodeEnv: string | undefined = process.env.NODE_ENV,
): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: nodeEnv === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  };
}
