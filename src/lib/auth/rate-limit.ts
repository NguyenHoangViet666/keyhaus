import "server-only";

import { and, desc, eq, gt, isNull, or } from "drizzle-orm";

import { db } from "@/lib/db/client";
import { withNamedLocks } from "@/lib/db/named-lock";
import { loginAttempts, passwordResetTokens } from "@/lib/db/schema";
import type { DbOrTx } from "@/lib/db/tx";
import {
  admitAttempt,
  ATTEMPT_PENDING_MS,
  evaluateRateLimit,
  LOGIN_EMAIL_RULE,
  LOGIN_IP_RULE,
  PASSWORD_RESET_RULE,
  retryAfterMinutes,
  type AttemptHistory,
  type RateLimitRule,
} from "@/lib/domain/rate-limit";

import { UNKNOWN_IP } from "./request-info";
import { hashToken } from "./tokens";

/**
 * Rate limits backed by `login_attempts` / `password_reset_tokens`
 * (PLAN 7.3). The window maths lives in `src/lib/domain/rate-limit.ts`.
 *
 * Comparing a password takes a quarter of a second, long enough for many
 * requests to pass a check that only counts what is over. So an attempt is
 * written down before the password is compared and gets its result after.
 */

export type LimitCheck =
  { limited: false } | { limited: true; retryAfterMinutes: number };

const limitedFor = (retryAfterMs: number) => ({
  limited: true as const,
  retryAfterMinutes: retryAfterMinutes(retryAfterMs),
});

/** Upper bound on rows read per check; blocked attempts are never recorded. */
const MAX_ROWS = 200;

type Attempt = { success: boolean | null; createdAt: Date };

/**
 * When the rows were written, never later than `now`: a request that got
 * ahead may have a clock a few milliseconds past ours, and still counts.
 */
const timesOf = (rows: ReadonlyArray<{ createdAt: Date }>, now: Date) =>
  rows.map(({ createdAt }) => (createdAt > now ? now : createdAt));

const windowStart = (rule: RateLimitRule, now: Date) =>
  new Date(now.getTime() - rule.windowMs);

function historyOf(
  rule: RateLimitRule,
  attempts: ReadonlyArray<Attempt>,
  now: Date,
): AttemptHistory {
  const pendingSince = now.getTime() - ATTEMPT_PENDING_MS;
  const isPending = ({ success, createdAt }: Attempt) =>
    success === null && createdAt.getTime() > pendingSince;
  return {
    rule,
    pending: timesOf(attempts.filter(isPending), now),
    failed: timesOf(
      attempts.filter((attempt) => !isPending(attempt)),
      now,
    ),
  };
}

/** Attempts for `email` in the window, after its latest success. */
async function emailHistory(
  executor: DbOrTx,
  email: string,
  now: Date,
): Promise<AttemptHistory> {
  const rows = await executor
    .select({
      success: loginAttempts.success,
      createdAt: loginAttempts.createdAt,
    })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.email, email),
        gt(loginAttempts.createdAt, windowStart(LOGIN_EMAIL_RULE, now)),
      ),
    )
    .orderBy(desc(loginAttempts.createdAt), desc(loginAttempts.id))
    .limit(MAX_ROWS);
  // A successful sign-in clears the earlier mistakes for this email.
  const success = rows.findIndex((row) => row.success === true);
  return historyOf(
    LOGIN_EMAIL_RULE,
    success < 0 ? rows : rows.slice(0, success),
    now,
  );
}

async function ipHistory(
  executor: DbOrTx,
  ip: string,
  now: Date,
): Promise<AttemptHistory> {
  const rows = await executor
    .select({
      success: loginAttempts.success,
      createdAt: loginAttempts.createdAt,
    })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.ip, ip),
        or(eq(loginAttempts.success, false), isNull(loginAttempts.success)),
        gt(loginAttempts.createdAt, windowStart(LOGIN_IP_RULE, now)),
      ),
    )
    .orderBy(desc(loginAttempts.createdAt))
    .limit(MAX_ROWS);
  return historyOf(LOGIN_IP_RULE, rows, now);
}

/**
 * Whether one more password may be compared: at most 5 wrong ones per email
 * and 20 per IP in 15 minutes. Requests without a known IP are only limited
 * per email (they would all share one counter).
 */
async function admission(
  executor: DbOrTx,
  email: string,
  ip: string,
  now: Date,
) {
  const histories = [await emailHistory(executor, email, now)];
  if (ip !== UNKNOWN_IP) histories.push(await ipHistory(executor, ip, now));
  return admitAttempt(histories, now);
}

/** Whether the wrong passwords so far have used up a limit. */
export async function checkLoginRateLimit(
  email: string,
  ip: string,
  now: Date = new Date(),
): Promise<LimitCheck> {
  const answer = await admission(db, email, ip, now);
  return answer.admit === "no"
    ? limitedFor(answer.retryAfterMs)
    : { limited: false };
}

/** Longest a request waits for others to finish, and between two looks. */
const WAIT_LIMIT_MS = 10_000;
const WAIT_STEP_MS = { first: 50, longest: 500 };

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Lock names have at most 64 characters, an email may have more. */
const lockName = (kind: "email" | "ip", value: string) =>
  `kh:login:${kind}:${hashToken(value).slice(0, 40)}`;

/**
 * Takes a place for one attempt, to be given its result with
 * `finishLoginAttempt`. Counting and writing the row happen under a lock on
 * the email and the IP; the password is compared after it is released.
 *
 * When the last places are taken by attempts still under way, this waits for
 * them: they may be right, as with one person signing in on two tabs.
 */
export async function startLoginAttempt(
  attempt: { email: string; ip: string },
  now: Date = new Date(),
): Promise<
  { limited: false; id: number } | Extract<LimitCheck, { limited: true }>
> {
  const email = attempt.email.slice(0, 191);
  const ip = attempt.ip.slice(0, 45);
  const names = [lockName("email", email)];
  if (ip !== UNKNOWN_IP) names.push(lockName("ip", ip));

  const started = Date.now();
  let step = WAIT_STEP_MS.first;
  for (;;) {
    const waited = Date.now() - started;
    const at = new Date(now.getTime() + waited);
    // Without the lock first: once a limit is reached, a flood of attempts
    // costs two reads each and queues up nowhere.
    let answer = await admission(db, email, ip, at);
    if (answer.admit === "yes") {
      const taken = await withNamedLocks(names, async (connection) => {
        const again = await admission(connection, email, ip, at);
        if (again.admit !== "yes") return again;
        const [row] = await connection
          .insert(loginAttempts)
          .values({ email, ip, success: null, createdAt: at })
          .$returningId();
        if (!row) throw new Error("login attempt insert returned no id");
        return { admit: "yes", id: row.id } as const;
      });
      if (taken && "id" in taken) return { limited: false, id: taken.id };
      answer = taken ?? { admit: "later" };
    }
    if (answer.admit === "no") return limitedFor(answer.retryAfterMs);
    if (waited > WAIT_LIMIT_MS) return limitedFor(0);
    await sleep(step);
    step = Math.min(step * 2, WAIT_STEP_MS.longest);
  }
}

/** Whether the password was right; null: it was never compared. */
export async function finishLoginAttempt(
  id: number,
  success: boolean | null,
): Promise<void> {
  const own = eq(loginAttempts.id, id);
  if (success === null) await db.delete(loginAttempts).where(own);
  else await db.update(loginAttempts).set({ success }).where(own);
}

/**
 * Forgot password: at most 3 reset links per account per hour. The caller
 * holds the lock on the user row, or two requests count the same links.
 */
export async function checkPasswordResetLimit(
  executor: DbOrTx,
  userId: number,
  now: Date,
): Promise<LimitCheck> {
  const rows = await executor
    .select({ createdAt: passwordResetTokens.createdAt })
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.userId, userId),
        gt(
          passwordResetTokens.createdAt,
          windowStart(PASSWORD_RESET_RULE, now),
        ),
      ),
    )
    .orderBy(desc(passwordResetTokens.createdAt))
    .limit(MAX_ROWS);
  const verdict = evaluateRateLimit(
    timesOf(rows, now),
    PASSWORD_RESET_RULE,
    now,
  );
  return verdict.limited
    ? limitedFor(verdict.retryAfterMs)
    : { limited: false };
}
