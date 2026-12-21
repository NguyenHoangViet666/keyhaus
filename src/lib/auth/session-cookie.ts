import "server-only";

import { cookies, headers } from "next/headers";

import { clientIp, userAgent } from "./request-info";
import { SESSION_COOKIE, sessionCookieOptions } from "./session-config";
import type { RequestMeta } from "./types";

/**
 * The `kh_session` cookie (PLAN 7.1). Reading works anywhere on the server;
 * `set`/`delete` only in Server Actions and Route Handlers.
 */

export async function readSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function setSessionCookie(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** IP + user agent of the current request, for sessions and rate limits. */
export async function currentRequestMeta(): Promise<RequestMeta> {
  const requestHeaders = await headers();
  return { ip: clientIp(requestHeaders), userAgent: userAgent(requestHeaders) };
}
