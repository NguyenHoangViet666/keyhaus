/**
 * Deadlock detection + retry, kept free of database imports so it can be
 * unit-tested. Used by `withTransaction` (tx.ts) and order placement (PLAN 6.7).
 */

/** MySQL `ER_LOCK_DEADLOCK`: "Deadlock found when trying to get lock". */
export const ER_LOCK_DEADLOCK = 1213;

type ErrorLike = { errno?: unknown; code?: unknown; cause?: unknown };

/** MySQL `ER_DUP_ENTRY`: a unique index already has this value. */
const ER_DUP_ENTRY = 1062;

/**
 * Whether `error` or anything in its `cause` chain is this MySQL error.
 * Drizzle wraps driver errors in `DrizzleQueryError` with the mysql2 error as
 * `cause`, so the chain has to be walked.
 */
function isMysqlError(error: unknown, errno: number, code: string): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 10 && current; depth += 1) {
    if (typeof current !== "object") return false;
    const candidate = current as ErrorLike;
    if (candidate.errno === errno || candidate.code === code) return true;
    current = candidate.cause;
  }
  return false;
}

export const isDeadlockError = (error: unknown): boolean =>
  isMysqlError(error, ER_LOCK_DEADLOCK, "ER_LOCK_DEADLOCK");

export const isDuplicateKeyError = (error: unknown): boolean =>
  isMysqlError(error, ER_DUP_ENTRY, "ER_DUP_ENTRY");

export type RetryOptions = {
  /** Extra attempts after the first one. PLAN 6.7: retry once. */
  retries?: number;
  /** Called before each retry (logging, tests). */
  onRetry?: (error: unknown, attempt: number) => void;
  /** Pause before a retry so the competing transaction can finish. */
  delayMs?: (attempt: number) => number;
};

const defaultDelay = (attempt: number) => 15 * attempt;

/** Runs `fn`, re-running it when it fails with a deadlock (at most `retries` times). */
export async function retryOnDeadlock<T>(
  fn: () => Promise<T>,
  { retries = 1, onRetry, delayMs = defaultDelay }: RetryOptions = {},
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= retries || !isDeadlockError(error)) throw error;
      onRetry?.(error, attempt + 1);
      const wait = delayMs(attempt + 1);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}
