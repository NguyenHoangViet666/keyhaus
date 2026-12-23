import { describe, expect, it } from "vitest";

import {
  admitAttempt,
  evaluateRateLimit,
  LOGIN_EMAIL_RULE,
  LOGIN_IP_RULE,
  PASSWORD_RESET_RULE,
  retryAfterMinutes,
} from "@/lib/domain/rate-limit";

const MINUTE = 60_000;
const now = new Date("2026-12-21T10:00:00.000Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * MINUTE);

describe("rate limit rules (PLAN 7.3)", () => {
  it("matches the plan numbers", () => {
    expect(LOGIN_EMAIL_RULE).toEqual({ limit: 5, windowMs: 15 * MINUTE });
    expect(LOGIN_IP_RULE).toEqual({ limit: 20, windowMs: 15 * MINUTE });
    expect(PASSWORD_RESET_RULE).toEqual({ limit: 3, windowMs: 60 * MINUTE });
  });
});

describe("evaluateRateLimit", () => {
  it("allows until the limit is reached", () => {
    const four = [ago(1), ago(2), ago(3), ago(4)];
    expect(evaluateRateLimit(four, LOGIN_EMAIL_RULE, now)).toEqual({
      limited: false,
      remaining: 1,
      retryAfterMs: 0,
    });
    expect(evaluateRateLimit([], LOGIN_EMAIL_RULE, now).remaining).toBe(5);
  });

  it("limits at the limit and waits for the oldest event to leave the window", () => {
    const five = [ago(10), ago(8), ago(6), ago(4), ago(2)];
    const verdict = evaluateRateLimit(five, LOGIN_EMAIL_RULE, now);
    expect(verdict.limited).toBe(true);
    expect(verdict.remaining).toBe(0);
    // The event 10 minutes ago expires in 5 minutes.
    expect(verdict.retryAfterMs).toBe(5 * MINUTE);
  });

  it("ignores events outside the window and in the future", () => {
    const events = [
      ago(16),
      ago(15),
      ago(30),
      new Date(now.getTime() + MINUTE),
      ago(1),
    ];
    expect(evaluateRateLimit(events, LOGIN_EMAIL_RULE, now)).toMatchObject({
      limited: false,
      remaining: 4,
    });
  });

  it("with more events than the limit, waits until enough of them expire", () => {
    // 7 failures (possible with concurrent requests): 3 must expire.
    const events = [ago(14), ago(12), ago(11), ago(9), ago(5), ago(3), ago(1)];
    const verdict = evaluateRateLimit(events, LOGIN_EMAIL_RULE, now);
    expect(verdict.limited).toBe(true);
    // The 3rd oldest (11 minutes ago) leaves the window in 4 minutes.
    expect(verdict.retryAfterMs).toBe(4 * MINUTE);
  });

  it("does not depend on the order of the input", () => {
    const sorted = [ago(10), ago(8), ago(6), ago(4), ago(2)];
    const shuffled = [
      sorted[3]!,
      sorted[0]!,
      sorted[4]!,
      sorted[1]!,
      sorted[2]!,
    ];
    expect(evaluateRateLimit(shuffled, LOGIN_EMAIL_RULE, now)).toEqual(
      evaluateRateLimit(sorted, LOGIN_EMAIL_RULE, now),
    );
  });

  it("locks for the whole window right after the 5th quick failure", () => {
    const burst = [ago(0.04), ago(0.03), ago(0.02), ago(0.01), now];
    const verdict = evaluateRateLimit(burst, LOGIN_EMAIL_RULE, now);
    expect(verdict.limited).toBe(true);
    expect(retryAfterMinutes(verdict.retryAfterMs)).toBe(15);
  });
});

describe("admitAttempt", () => {
  const email = (failed: Date[], pending: Date[]) => ({
    rule: LOGIN_EMAIL_RULE,
    failed,
    pending,
  });
  const some = (count: number) => Array.from({ length: count }, () => ago(1));

  it("lets an attempt in while there is a place left", () => {
    expect(admitAttempt([email([], [])], now)).toEqual({ admit: "yes" });
    expect(admitAttempt([email(some(2), some(2))], now)).toEqual({
      admit: "yes",
    });
  });

  it("refuses once the wrong passwords alone reach the limit", () => {
    expect(admitAttempt([email(some(5), [])], now)).toEqual({
      admit: "no",
      retryAfterMs: 14 * MINUTE,
    });
  });

  it("only asks to wait when it depends on attempts under way", () => {
    expect(admitAttempt([email(some(4), some(1))], now)).toEqual({
      admit: "later",
    });
    expect(admitAttempt([email([], some(5))], now)).toEqual({ admit: "later" });
  });

  it("obeys the strictest rule, and names the longest wait", () => {
    const ip = { rule: LOGIN_IP_RULE, failed: some(19), pending: some(1) };
    expect(admitAttempt([email([], []), ip], now)).toEqual({ admit: "later" });
    expect(
      admitAttempt(
        [
          email(some(5), []),
          { ...ip, failed: Array.from({ length: 20 }, () => ago(0)) },
        ],
        now,
      ),
    ).toEqual({ admit: "no", retryAfterMs: 15 * MINUTE });
  });
});

describe("retryAfterMinutes", () => {
  it("rounds up and never says 0", () => {
    expect(retryAfterMinutes(0)).toBe(1);
    expect(retryAfterMinutes(1)).toBe(1);
    expect(retryAfterMinutes(MINUTE)).toBe(1);
    expect(retryAfterMinutes(MINUTE + 1)).toBe(2);
    expect(retryAfterMinutes(15 * MINUTE)).toBe(15);
  });
});
