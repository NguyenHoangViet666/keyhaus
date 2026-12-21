import { NextResponse, type NextRequest } from "next/server";

import {
  isWellFormedToken,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth/session-config";

/**
 * Early, optimistic checks only (PLAN 2.2.5, 7.4). No database here: the
 * real checks are `requireUser` / `requireRole` in the Data Access Layer.
 *
 * 1. Visiting /account, /checkout or /admin without a session cookie
 *    redirects to /login?next=<path>.
 * 2. A full page load that carries the cookie re-issues it for another
 *    30 days, so the cookie slides along with `sessions.expires_at`.
 */

const PROTECTED_PREFIXES = ["/account", "/checkout", "/admin"];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function isDocumentRequest(request: NextRequest): boolean {
  const dest = request.headers.get("sec-fetch-dest");
  if (dest) return dest === "document";
  return (
    !request.headers.has("rsc") &&
    (request.headers.get("accept") ?? "").includes("text/html")
  );
}

export function proxy(request: NextRequest) {
  const isRead = request.method === "GET" || request.method === "HEAD";
  const raw = request.cookies.get(SESSION_COOKIE)?.value;
  const token = isWellFormedToken(raw) ? raw : null;

  // Server Actions (POST) check the session themselves; only redirect reads.
  if (!token && isRead && isProtected(request.nextUrl.pathname)) {
    const login = new URL("/login", request.url);
    login.searchParams.set(
      "next",
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
    );
    const response = NextResponse.redirect(login);
    if (raw !== undefined) response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  const response = NextResponse.next();
  if (raw !== undefined && !token) {
    response.cookies.delete(SESSION_COOKIE);
  } else if (token && isRead && isDocumentRequest(request)) {
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  }
  return response;
}

export const config = {
  // Pages only: skip build assets, API routes and files with an extension.
  matcher: ["/((?!api/|_next/static|_next/image|.*\\.[A-Za-z0-9]+$).*)"],
};
