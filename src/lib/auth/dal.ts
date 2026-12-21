import "server-only";

import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";

import type { UserRole } from "@/lib/domain/enums";

import { loginPathFor } from "./safe-redirect";
import { validateSessionToken } from "./session";
import { readSessionToken } from "./session-cookie";
import type { Session, UserDTO } from "./types";

/**
 * Data Access Layer (PLAN 7.4): the only place that turns the session cookie
 * into a user. Every Server Action, Route Handler and protected page calls
 * one of these, even when `proxy.ts` already let the request through.
 *
 * Reads cookies, so callers in Server Components must sit behind <Suspense>
 * (PLAN 2.2). `cache` dedupes the lookup within one render.
 */

export type CurrentSession = { session: Session; user: UserDTO };

export const getSession = cache(async (): Promise<CurrentSession | null> => {
  const token = await readSessionToken();
  if (!token) return null;
  // Session expiry depends on the clock: keep it out of every prerender,
  // including runtime prefetches where cookies() already resolved.
  await io();
  const validated = await validateSessionToken(token, new Date());
  return validated
    ? { session: validated.session, user: validated.user }
    : null;
});

export async function getCurrentUser(): Promise<UserDTO | null> {
  return (await getSession())?.user ?? null;
}

/**
 * The signed-in user, or a redirect to `/login?next=<nextPath>`.
 * Pass the path of the page (or the page an action belongs to).
 */
export async function requireUser(nextPath = "/account"): Promise<UserDTO> {
  return (await requireSession(nextPath)).user;
}

/** Like `requireUser`, plus the session (e.g. to keep it on password change). */
export async function requireSession(
  nextPath = "/account",
): Promise<CurrentSession> {
  const current = await getSession();
  if (!current) redirect(loginPathFor(nextPath));
  return current;
}

/**
 * A signed-in user with one of `roles`. Anonymous visitors go to the login
 * page; signed-in users without the role get a 404, so the admin area does
 * not even admit it exists (PLAN 7.4).
 */
export async function requireRole(
  roles: ReadonlyArray<UserRole>,
  nextPath = "/admin",
): Promise<UserDTO> {
  const user = await requireUser(nextPath);
  if (!roles.includes(user.role)) notFound();
  return user;
}
