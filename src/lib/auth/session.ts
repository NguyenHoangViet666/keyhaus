import "server-only";

import { and, eq, lte, ne } from "drizzle-orm";

import { db } from "@/lib/db/client";
import { sessions, users } from "@/lib/db/schema";
import type { DbOrTx } from "@/lib/db/tx";

import {
  isWellFormedToken,
  SESSION_RENEW_WITHIN_MS,
  SESSION_TTL_MS,
} from "./session-config";
import { generateToken, hashToken } from "./tokens";
import type { Session, UserDTO } from "./types";

/**
 * Database side of sessions (PLAN 7.1). No Next.js APIs here: the cookie is
 * handled by `session-cookie.ts`, so this module is testable on its own.
 */

/** Columns that make up a `UserDTO`. */
export const userDtoColumns = {
  id: users.id,
  email: users.email,
  fullName: users.fullName,
  phone: users.phone,
  role: users.role,
  pointsBalance: users.pointsBalance,
  emailVerifiedAt: users.emailVerifiedAt,
  createdAt: users.createdAt,
} as const;

type UserDtoRow = {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserDTO["role"];
  pointsBalance: number;
  emailVerifiedAt: Date | null;
  createdAt: Date;
};

export function toUserDTO(row: UserDtoRow): UserDTO {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    phone: row.phone,
    role: row.role,
    pointsBalance: row.pointsBalance,
    emailVerified: row.emailVerifiedAt !== null,
    createdAt: row.createdAt,
  };
}

export type SessionMeta = {
  ip?: string | null;
  userAgent?: string | null;
};

export type CreatedSession = {
  /** Raw token for the cookie. Never stored. */
  token: string;
  session: Session;
};

/** Starts a 30-day session for `userId`. */
export async function createSession(
  userId: number,
  meta: SessionMeta = {},
  now: Date = new Date(),
  executor: DbOrTx = db,
): Promise<CreatedSession> {
  const token = generateToken();
  const session: Session = {
    id: hashToken(token),
    userId,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
  };
  await executor.insert(sessions).values({
    id: session.id,
    userId,
    expiresAt: session.expiresAt,
    ip: meta.ip?.slice(0, 45) ?? null,
    userAgent: meta.userAgent?.slice(0, 255) ?? null,
    createdAt: now,
    updatedAt: now,
  });
  return { token, session };
}

export type ValidatedSession = {
  session: Session;
  user: UserDTO;
  /** True when this check pushed `expires_at` back (sliding renewal). */
  renewed: boolean;
};

/**
 * Looks up the session behind a cookie token. Returns null (and deletes the
 * row) when it has expired or the account is locked. Renews it for another
 * 30 days when fewer than 15 remain.
 */
export async function validateSessionToken(
  token: string,
  now: Date = new Date(),
): Promise<ValidatedSession | null> {
  if (!isWellFormedToken(token)) return null;
  const sessionId = hashToken(token);

  const [row] = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      lockedAt: users.lockedAt,
      ...userDtoColumns,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, sessionId))
    .limit(1);
  if (!row) return null;

  if (row.expiresAt.getTime() <= now.getTime() || row.lockedAt !== null) {
    await db.delete(sessions).where(eq(sessions.id, sessionId));
    return null;
  }

  let expiresAt = row.expiresAt;
  let renewed = false;
  if (expiresAt.getTime() - now.getTime() < SESSION_RENEW_WITHIN_MS) {
    expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    renewed = true;
    await db
      .update(sessions)
      .set({ expiresAt, updatedAt: now })
      .where(eq(sessions.id, sessionId));
  }

  return {
    session: { id: sessionId, userId: row.id, expiresAt },
    user: toUserDTO(row),
    renewed,
  };
}

/** Ends the session behind `token` (logout). Unknown tokens are ignored. */
export async function deleteSessionByToken(token: string): Promise<void> {
  if (!isWellFormedToken(token)) return;
  await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
}

/**
 * Ends every session of `userId`, optionally keeping one (the device that
 * changed the password). Returns how many were removed.
 */
export async function deleteUserSessions(
  userId: number,
  options: { exceptSessionId?: string } = {},
  executor: DbOrTx = db,
): Promise<number> {
  const condition = options.exceptSessionId
    ? and(eq(sessions.userId, userId), ne(sessions.id, options.exceptSessionId))
    : eq(sessions.userId, userId);
  const [result] = await executor.delete(sessions).where(condition);
  return result.affectedRows;
}

/** Housekeeping: drops expired sessions of one user (called on login). */
export async function deleteExpiredSessions(
  userId: number,
  now: Date = new Date(),
): Promise<void> {
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), lte(sessions.expiresAt, now)));
}
