import { describe, expect, it } from "vitest";

import {
  MAIL_LEASE_MS,
  MAIL_MAX_ATTEMPTS,
  mailFailure,
  nextMailAttempt,
} from "@/lib/domain/mail-retry";

const NOW = new Date("2026-12-20T03:00:00Z");

describe("nextMailAttempt", () => {
  it("waits longer after every failure, then gives up", () => {
    const waits = Array.from({ length: MAIL_MAX_ATTEMPTS }, (_, index) => {
      const at = nextMailAttempt(index + 1, NOW);
      return at === null ? null : (at.getTime() - NOW.getTime()) / 60_000;
    });
    expect(waits).toEqual([1, 5, 15, 60, 180, 360, 720, null]);
    expect(nextMailAttempt(MAIL_MAX_ATTEMPTS + 1, NOW)).toBeNull();
  });

  it("covers an outage of most of a day", () => {
    let at = NOW;
    for (let attempt = 1; attempt < MAIL_MAX_ATTEMPTS; attempt += 1) {
      at = nextMailAttempt(attempt, at)!;
    }
    expect((at.getTime() - NOW.getTime()) / 3_600_000).toBeGreaterThan(20);
  });

  it("holds a mail longer than an attempt can take", () => {
    expect(MAIL_LEASE_MS).toBeGreaterThanOrEqual(2 * 60_000);
  });
});

describe("mailFailure", () => {
  it.each([
    ["an unknown mailbox", "RCPT TO", 550, "550 5.1.1 no such user"],
    ["a message that is too large", "DATA", 552, "552 5.3.4 too big"],
    ["a refusal without a detail code", "RCPT TO", 554, "554 no"],
  ])("does not try again: %s", (_, command, responseCode, response) => {
    expect(mailFailure({ command, responseCode, response })).toBe("refused");
  });

  it.each([
    ["a full or greylisted mailbox", "RCPT TO", 451, "451 4.7.1 later"],
    ["a server that is short of space", "DATA", 452, "452 4.3.1 full"],
    ["a relay that is not allowed", "RCPT TO", 554, "554 5.7.1 relay denied"],
    ["a login that is missing", "RCPT TO", 530, "530 log in first"],
    ["commands out of order", "DATA", 503, "503 bad sequence"],
    ["a sender that is not accepted", "MAIL FROM", 550, "550 5.1.8 who?"],
  ])("tries again: %s", (_, command, responseCode, response) => {
    expect(mailFailure({ command, responseCode, response })).toBe("retry");
  });

  it("does not stop the other mails for one that is malformed", () => {
    expect(mailFailure({ command: "API" })).toBe("retry");
  });

  it.each([
    ["nobody answers", { command: "CONN" }],
    ["it closes the connection", { command: "DATA" }],
    ["it is shutting down", { command: "RCPT TO", responseCode: 421 }],
    ["it greets with an error", { command: "CONN", responseCode: 554 }],
    ["it does not know our password", { command: "AUTH", responseCode: 535 }],
    ["the error is not from the mail server", {}],
  ])("the server is not usable: %s", (_, error) => {
    expect(mailFailure(error)).toBe("unreachable");
  });
});
