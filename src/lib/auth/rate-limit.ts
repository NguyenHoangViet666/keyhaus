import "server-only";

import { and, desc, eq, gt } from "drizzle-orm";

import { db } from "@/lib/db/client";
import { loginAttempts, passwordResetTokens } from "@/lib/db/schema";
import {
  evaluateRateLimit,
  LOGIN_EMAIL_RULE,
  LOGIN_IP_RULE,
  PASSWORD_RESET_RULE,
  retryAfterMinutes,
  type RateLimitVerdict,
} from "@/lib/domain/rate-limit";

import { UNKNOWN_IP } from "./request-info";

/**
 * Rate limits backed by `login_attempts` / `password_reset_tokens`
 * (PLAN 7.3). The window maths lives in `src/lib/domain/rate-limit.ts`.
 */

export type LimitCheck =
  { limited: false } | { limited: true; retryAfterMinutes: number };

/** Upper bound on rows read per check; blocked attempts are never recorded. */
const MAX_ROWS = 200;

function toCheck(verdicts: RateLimitVerdict[]): LimitCheck {
  const limited = verdicts.filter((verdict) => verdict.limited);
  if (limited.length === 0) return { limited: false };
  const waitMs = Math.max(...limited.map((verdict) => verdict.retryAfterMs));
  return { limited: true, retryAfterMinutes: retryAfterMinutes(waitMs) };
}

/** Failed logins for `email` in the window, after its latest success. */
async function recentEmailFailures(email: string, now: Date): Promise<Date[]> {
  const since = new Date(now.getTime() - LOGIN_EMAIL_RULE.windowMs);
  const rows = await db
    .select({
      success: loginAttempts.success,
      createdAt: loginAttempts.createdAt,
    })
    .from(loginAttempts)
    .where(
      and(eq(loginAttempts.email, email), gt(loginAttempts.createdAt, since)),
    )
    .orderBy(desc(loginAttempts.createdAt), desc(loginAttempts.id))
    .limit(MAX_ROWS);
  const failures: Date[] = [];
  for (const row of rows) {
    // A successful sign-in clears the earlier mistakes for this email.
    if (row.success) break;
    failures.push(row.createdAt);
  }
  return failures;
}

async function recentIpFailures(ip: string, now: Date): Promise<Date[]> {
  const since = new Date(now.getTime() - LOGIN_IP_RULE.windowMs);
  const rows = await db
    .select({ createdAt: loginAttempts.createdAt })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.ip, ip),
        eq(loginAttempts.success, false),
        gt(loginAttempts.createdAt, since),
      ),
    )
    .orderBy(desc(loginAttempts.createdAt))
    .limit(MAX_ROWS);
  return rows.map((row) => row.createdAt);
}

/**
 * Whether another sign-in attempt is allowed: at most 5 wrong passwords per
 * email and 20 failed attempts per IP in 15 minutes. Requests without a
 * known IP are only limited per email (they would all share one counter).
 */
export async function checkLoginRateLimit(
  email: string,
  ip: string,
  now: Date = new Date(),
): Promise<LimitCheck> {
  const verdicts = [
    evaluateRateLimit(
      await recentEmailFailures(email, now),
      LOGIN_EMAIL_RULE,
      now,
    ),
  ];
  if (ip !== UNKNOWN_IP) {
    verdicts.push(
      evaluateRateLimit(await recentIpFailures(ip, now), LOGIN_IP_RULE, now),
    );
  }
  return toCheck(verdicts);
}

export async function recordLoginAttempt(
  attempt: { email: string; ip: string; success: boolean },
  now: Date = new Date(),
): Promise<void> {
  await db.insert(loginAttempts).values({
    email: attempt.email.slice(0, 191),
    ip: attempt.ip.slice(0, 45),
    success: attempt.success,
    createdAt: now,
  });
}

/** Forgot password: at most 3 reset links per account per hour. */
export async function checkPasswordResetLimit(
  userId: number,
  now: Date = new Date(),
): Promise<LimitCheck> {
  const since = new Date(now.getTime() - PASSWORD_RESET_RULE.windowMs);
  const rows = await db
    .select({ createdAt: passwordResetTokens.createdAt })
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.userId, userId),
        gt(passwordResetTokens.createdAt, since),
      ),
    )
    .orderBy(desc(passwordResetTokens.createdAt))
    .limit(MAX_ROWS);
  return toCheck([
    evaluateRateLimit(
      rows.map((row) => row.createdAt),
      PASSWORD_RESET_RULE,
      now,
    ),
  ]);
}
