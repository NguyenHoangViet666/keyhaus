/**
 * Where to send the user after signing in (PLAN 8.3, 13: no open redirect).
 * Pure, shared by the auth actions, the login page and `proxy.ts`.
 */

export const DEFAULT_AFTER_LOGIN = "/account";

/** Auth pages never make sense as a destination: they would loop. */
const AUTH_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];

const MAX_LENGTH = 512;
const PLACEHOLDER_ORIGIN = "http://keyhaus.invalid";

/**
 * Returns `raw` when it is a same-site path such as `/account/orders?page=2`,
 * otherwise `fallback`. Rejects absolute URLs, protocol-relative `//host`,
 * backslash tricks (`/\host`), control characters and auth pages.
 */
export function safeNextPath(
  raw: unknown,
  fallback: string = DEFAULT_AFTER_LOGIN,
): string {
  if (typeof raw !== "string") return fallback;
  const value = raw.trim();
  if (value === "" || value.length > MAX_LENGTH) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  // Browsers treat "\" like "/" in URLs, and control characters are stripped
  // before parsing, so "/\evil.com" or "/\t/evil.com" could leave the site.
  if (value.includes("\\") || hasControlCharacter(value)) return fallback;

  let url: URL;
  try {
    url = new URL(value, PLACEHOLDER_ORIGIN);
  } catch {
    return fallback;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN) return fallback;

  const isAuthPage = AUTH_PATHS.some(
    (path) => url.pathname === path || url.pathname.startsWith(`${path}/`),
  );
  if (isAuthPage) return fallback;

  return `${url.pathname}${url.search}${url.hash}`;
}

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** `/login?next=…` for a page the visitor tried to open. */
export function loginPathFor(nextPath: string): string {
  const next = safeNextPath(nextPath, "");
  return next ? `/login?next=${encodeURIComponent(next)}` : "/login";
}
