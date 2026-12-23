import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db/client";
import { isDuplicateKeyError } from "@/lib/db/retry";
import { passwordResetTokens, users } from "@/lib/db/schema";
import { withTransaction, type WithTransactionOptions } from "@/lib/db/tx";
import { getEnv } from "@/lib/env";
import { deliverAfterResponse } from "@/lib/mail/after-response";
import { passwordResetEmail } from "@/lib/mail/templates";
import { queueMail } from "@/lib/mail/transport";

import { hashPassword, verifyPassword } from "./password";
import {
  checkLoginRateLimit,
  checkPasswordResetLimit,
  finishLoginAttempt,
  startLoginAttempt,
} from "./rate-limit";
import {
  createSession,
  deleteExpiredSessions,
  deleteUserSessions,
  toUserDTO,
  userDtoColumns,
  type CreatedSession,
} from "./session";
import { isWellFormedToken, PASSWORD_RESET_TTL_MS } from "./session-config";
import { generateToken, hashToken } from "./tokens";
import type { RequestMeta, UserDTO } from "./types";

/**
 * Account use cases (PLAN 7). Inputs are already validated by zod in the
 * Server Actions; this layer owns the rules and the database, and never
 * touches cookies, headers or redirects so it can be tested directly.
 */

const READ_COMMITTED: WithTransactionOptions = {
  config: { isolationLevel: "read committed" },
};

export type SignedIn = { ok: true; user: UserDTO } & CreatedSession;

// ---- register -------------------------------------------------------------

export type RegisterResult = SignedIn | { ok: false; reason: "email_taken" };

/** Creates a customer account and signs it in. */
export async function registerUser(
  input: { fullName: string; email: string; password: string },
  meta: RequestMeta,
  now: Date = new Date(),
): Promise<RegisterResult> {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);
  if (existing) return { ok: false, reason: "email_taken" };

  const passwordHash = await hashPassword(input.password);
  let userId: number;
  try {
    const [inserted] = await db
      .insert(users)
      .values({
        email: input.email,
        passwordHash,
        fullName: input.fullName,
        role: "customer",
        lastLoginAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();
    if (!inserted) throw new Error("user insert returned no id");
    userId = inserted.id;
  } catch (error) {
    // Two sign-ups with the same email at once: the unique index decides.
    if (isDuplicateKeyError(error)) return { ok: false, reason: "email_taken" };
    throw error;
  }

  const user = await findUserDTO(userId);
  if (!user) throw new Error(`user ${userId} vanished after insert`);
  const created = await createSession(userId, meta, now);
  return { ok: true, user, ...created };
}

// ---- login ----------------------------------------------------------------

export type LoginResult =
  | SignedIn
  | { ok: false; reason: "invalid_credentials" }
  | { ok: false; reason: "locked" }
  | { ok: false; reason: "rate_limited"; retryAfterMinutes: number };

/**
 * Checks email + password with the PLAN 7.3 limits. The 5th wrong password
 * already answers `rate_limited`, so the user learns about the pause at once.
 * A locked account is only reported once the password is right, so the
 * message does not reveal anything to someone guessing.
 */
export async function authenticate(
  input: { email: string; password: string },
  meta: RequestMeta,
  now: Date = new Date(),
): Promise<LoginResult> {
  const attempt = await startLoginAttempt(
    { email: input.email, ip: meta.ip },
    now,
  );
  if (attempt.limited) {
    return {
      ok: false,
      reason: "rate_limited",
      retryAfterMinutes: attempt.retryAfterMinutes,
    };
  }

  const { account, passwordOk } = await comparePassword(input).catch(
    async (error: unknown) => {
      // Our own trouble is not a wrong password.
      await finishLoginAttempt(attempt.id, null).catch(() => {});
      throw error;
    },
  );
  const signsIn = passwordOk && account?.lockedAt === null;
  await finishLoginAttempt(attempt.id, signsIn);

  if (!account || !passwordOk) {
    const after = await checkLoginRateLimit(input.email, meta.ip, now);
    return after.limited
      ? {
          ok: false,
          reason: "rate_limited",
          retryAfterMinutes: after.retryAfterMinutes,
        }
      : { ok: false, reason: "invalid_credentials" };
  }
  if (!signsIn) return { ok: false, reason: "locked" };

  await db
    .update(users)
    .set({ lastLoginAt: now })
    .where(eq(users.id, account.id));
  await deleteExpiredSessions(account.id, now);
  const created = await createSession(account.id, meta, now);
  return { ok: true, user: toUserDTO(account), ...created };
}

/** Always runs bcrypt, even for unknown emails (PLAN 7.2). */
async function comparePassword(input: { email: string; password: string }) {
  const [account] = await db
    .select({
      passwordHash: users.passwordHash,
      lockedAt: users.lockedAt,
      ...userDtoColumns,
    })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);
  const passwordOk = await verifyPassword(
    input.password,
    account?.passwordHash,
  );
  return { account, passwordOk };
}

// ---- forgot / reset password ---------------------------------------------

export type ResetRequestOutcome =
  "sent" | "unknown_email" | "locked" | "rate_limited";

/**
 * Emails a single-use reset link valid for 30 minutes; the mail goes out
 * after the response, or not at all once the link is dead. The caller must show
 * the same message whatever the outcome (PLAN 7.1); the outcome only exists
 * for logs and tests. Issuing a new link cancels the older unused ones.
 */
export async function requestPasswordReset(
  email: string,
  now: Date = new Date(),
): Promise<ResetRequestOutcome> {
  const [account] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      lockedAt: users.lockedAt,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (!account) return "unknown_email";
  if (account.lockedAt !== null) return "locked";

  const token = generateToken();
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
  const resetUrl = new URL("/reset-password", getEnv().APP_URL);
  resetUrl.searchParams.set("token", token);
  const mail = passwordResetEmail({
    fullName: account.fullName,
    resetUrl: resetUrl.toString(),
    expiresAt,
  });
  const mailId = await withTransaction(async (tx) => {
    // One request after the other per account, so the 4th sees the 3rd. Read
    // committed: what is counted next is what was there when the lock came.
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, account.id))
      .for("update");
    const limit = await checkPasswordResetLimit(tx, account.id, now);
    if (limit.limited) return null;
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: now, updatedAt: now })
      .where(
        and(
          eq(passwordResetTokens.userId, account.id),
          isNull(passwordResetTokens.usedAt),
        ),
      );
    await tx.insert(passwordResetTokens).values({
      tokenHash: hashToken(token),
      userId: account.id,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    });
    return queueMail({ to: email, ...mail, expiresAt }, tx);
  }, READ_COMMITTED);
  if (mailId === null) return "rate_limited";
  deliverAfterResponse([mailId]);
  return "sent";
}

/** Whether a reset link can still be used (for the reset page). */
export async function isPasswordResetTokenUsable(
  token: string,
  now: Date = new Date(),
): Promise<boolean> {
  if (!isWellFormedToken(token)) return false;
  const [row] = await db
    .select({
      expiresAt: passwordResetTokens.expiresAt,
      usedAt: passwordResetTokens.usedAt,
      lockedAt: users.lockedAt,
    })
    .from(passwordResetTokens)
    .innerJoin(users, eq(users.id, passwordResetTokens.userId))
    .where(eq(passwordResetTokens.tokenHash, hashToken(token)))
    .limit(1);
  return (
    row !== undefined &&
    row.usedAt === null &&
    row.lockedAt === null &&
    row.expiresAt.getTime() > now.getTime()
  );
}

export type ResetPasswordResult =
  | { ok: true; userId: number; signedOutSessions: number }
  | { ok: false; reason: "invalid_token" };

/**
 * Sets a new password from a reset link: the link is spent, every other
 * pending link is cancelled and every session of the account is ended.
 */
export async function resetPasswordWithToken(
  token: string,
  newPassword: string,
  now: Date = new Date(),
): Promise<ResetPasswordResult> {
  if (!isWellFormedToken(token)) return { ok: false, reason: "invalid_token" };
  const tokenHash = hashToken(token);
  // Hash first: bcrypt is slow and must not run while holding row locks.
  const passwordHash = await hashPassword(newPassword);

  return withTransaction(async (tx) => {
    const [row] = await tx
      .select({
        id: passwordResetTokens.id,
        userId: passwordResetTokens.userId,
        expiresAt: passwordResetTokens.expiresAt,
        usedAt: passwordResetTokens.usedAt,
      })
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.tokenHash, tokenHash))
      .limit(1)
      .for("update");
    if (
      !row ||
      row.usedAt !== null ||
      row.expiresAt.getTime() <= now.getTime()
    ) {
      return { ok: false, reason: "invalid_token" } as const;
    }

    const [account] = await tx
      .select({ lockedAt: users.lockedAt })
      .from(users)
      .where(eq(users.id, row.userId))
      .limit(1);
    if (!account || account.lockedAt !== null) {
      return { ok: false, reason: "invalid_token" } as const;
    }

    await tx
      .update(users)
      .set({ passwordHash, updatedAt: now })
      .where(eq(users.id, row.userId));
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: now, updatedAt: now })
      .where(
        and(
          eq(passwordResetTokens.userId, row.userId),
          isNull(passwordResetTokens.usedAt),
        ),
      );
    const signedOutSessions = await deleteUserSessions(row.userId, {}, tx);
    return { ok: true, userId: row.userId, signedOutSessions } as const;
  });
}

// ---- signed-in account -----------------------------------------------------

export type ChangePasswordResult =
  | { ok: true; signedOutSessions: number }
  | { ok: false; reason: "wrong_password" };

/**
 * Changes the password after checking the current one, then ends every
 * other session of the account (PLAN 7.1). The current session stays.
 */
export async function changePassword(
  userId: number,
  currentSessionId: string,
  input: { currentPassword: string; newPassword: string },
  now: Date = new Date(),
): Promise<ChangePasswordResult> {
  const [account] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const currentOk = await verifyPassword(
    input.currentPassword,
    account?.passwordHash,
  );
  if (!account || !currentOk) return { ok: false, reason: "wrong_password" };

  const passwordHash = await hashPassword(input.newPassword);
  return withTransaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash, updatedAt: now })
      .where(eq(users.id, userId));
    // A reset link sent before the change must not undo it.
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: now, updatedAt: now })
      .where(
        and(
          eq(passwordResetTokens.userId, userId),
          isNull(passwordResetTokens.usedAt),
        ),
      );
    const signedOutSessions = await deleteUserSessions(
      userId,
      { exceptSessionId: currentSessionId },
      tx,
    );
    return { ok: true, signedOutSessions } as const;
  });
}

/** Saves name + phone. Email is the login and is not editable here. */
export async function updateProfile(
  userId: number,
  input: { fullName: string; phone: string | null },
): Promise<UserDTO> {
  await db
    .update(users)
    .set({ fullName: input.fullName, phone: input.phone })
    .where(eq(users.id, userId));
  const user = await findUserDTO(userId);
  if (!user) throw new Error(`user ${userId} not found`);
  return user;
}

export async function findUserDTO(userId: number): Promise<UserDTO | null> {
  const [row] = await db
    .select(userDtoColumns)
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ? toUserDTO(row) : null;
}
