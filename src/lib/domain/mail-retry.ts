/**
 * What to do with a mail that did not go out (PLAN 2.1). Pure rules; the
 * outbox itself is in src/lib/mail/transport.ts.
 */

const MINUTE = 60_000;

/**
 * How long a mail waits after its 1st, 2nd, ... failed attempt. Minutes at
 * first (a restart), then hours (an outage), about 22 hours in all.
 */
const RETRY_WAITS = [1, 5, 15, 60, 180, 360, 720].map(
  (minutes) => minutes * MINUTE,
);

/** After this many attempts the mail is `failed` for good. */
export const MAIL_MAX_ATTEMPTS = RETRY_WAITS.length + 1;

/**
 * How long an attempt may hold a mail before others take over: only a
 * process that died needs longer (one attempt is cut off after a minute).
 */
export const MAIL_LEASE_MS = 5 * MINUTE;

/** When to try again after `attempts` failures; null: give up. */
export function nextMailAttempt(attempts: number, now: Date): Date | null {
  const wait = RETRY_WAITS[attempts - 1];
  return wait === undefined ? null : new Date(now.getTime() + wait);
}

/** The fields nodemailer puts on an error that matter here. */
export type MailError = {
  /**
   * SMTP command the server was answering, "CONN" for the connection, "API"
   * for a mail that nodemailer itself could not make sense of.
   */
  command?: unknown;
  /** Three-digit SMTP reply, when there was one. */
  responseCode?: unknown;
  /** The whole reply line. */
  response?: unknown;
};

/**
 * - `refused`: the server took a look at this mail and will never accept it.
 * - `retry`: something about this mail did not work out this time.
 * - `unreachable`: no connection, no greeting, wrong login. Every other mail
 *   would meet the same, so there is no point in going on right now.
 */
export type MailFailure = "refused" | "retry" | "unreachable";

export function mailFailure(error: MailError): MailFailure {
  const { command, responseCode, response } = error;
  if (command === "API") return "retry";
  if (typeof responseCode !== "number" || responseCode === 421) {
    return "unreachable";
  }
  if (command === "MAIL FROM") return "retry";
  if (command !== "RCPT TO" && command !== "DATA") return "unreachable";
  // 503 is about the order of commands. 530 and 5.7.x mean "you may not":
  // a wrong login or a relay that is not set up, which the shop can repair.
  const permanent =
    responseCode >= 500 &&
    responseCode !== 503 &&
    responseCode !== 530 &&
    !(typeof response === "string" && /^\d{3}[ -]5\.7\./.test(response));
  return permanent ? "refused" : "retry";
}
