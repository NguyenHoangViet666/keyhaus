/**
 * Sliding-window rate limits (PLAN 7.3). Pure: callers load the timestamps of
 * the events that count (failed logins, reset requests...) and pass `now`.
 */

export type RateLimitRule = {
  /** Events allowed inside one window. The (limit + 1)-th is refused. */
  limit: number;
  windowMs: number;
};

export type RateLimitVerdict = {
  limited: boolean;
  /** Events still allowed before the limit is reached (0 when limited). */
  remaining: number;
  /** How long until one more event is allowed again; 0 when not limited. */
  retryAfterMs: number;
};

const MINUTE = 60_000;

/** Login: 5 wrong passwords per email per 15 minutes. */
export const LOGIN_EMAIL_RULE: RateLimitRule = {
  limit: 5,
  windowMs: 15 * MINUTE,
};
/** Login: 20 failed attempts per IP per 15 minutes. */
export const LOGIN_IP_RULE: RateLimitRule = {
  limit: 20,
  windowMs: 15 * MINUTE,
};
/** Forgot password: 3 requests per email per hour. */
export const PASSWORD_RESET_RULE: RateLimitRule = {
  limit: 3,
  windowMs: 60 * MINUTE,
};

/**
 * Decides whether one more event is allowed, given the times of the earlier
 * events that count against `rule`. Events older than the window (or in the
 * future, from clock skew) are ignored.
 *
 * When limited, `retryAfterMs` is the time until enough old events have left
 * the window for the count to drop below `limit` again.
 */
export function evaluateRateLimit(
  events: ReadonlyArray<Date>,
  rule: RateLimitRule,
  now: Date,
): RateLimitVerdict {
  const nowMs = now.getTime();
  const windowStart = nowMs - rule.windowMs;
  const inWindow = events
    .map((event) => event.getTime())
    .filter((time) => time > windowStart && time <= nowMs)
    .sort((a, b) => a - b);

  if (inWindow.length < rule.limit) {
    return {
      limited: false,
      remaining: rule.limit - inWindow.length,
      retryAfterMs: 0,
    };
  }

  // The count drops below the limit once this many of the oldest events expire.
  const mustExpire = inWindow.length - rule.limit + 1;
  const unlockingEvent = inWindow[mustExpire - 1] ?? nowMs;
  return {
    limited: true,
    remaining: 0,
    retryAfterMs: Math.max(unlockingEvent + rule.windowMs - nowMs, 0),
  };
}

/** Whole minutes for "Thử lại sau X phút", never less than 1. */
export function retryAfterMinutes(retryAfterMs: number): number {
  return Math.max(1, Math.ceil(retryAfterMs / MINUTE));
}
