import "server-only";

import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
import type { Transporter } from "nodemailer";

import { db } from "@/lib/db/client";
import { outboxEmails } from "@/lib/db/schema";
import type { DbOrTx } from "@/lib/db/tx";
import {
  MAIL_LEASE_MS,
  MAIL_MAX_ATTEMPTS,
  mailFailure,
  nextMailAttempt,
  type MailError,
} from "@/lib/domain/mail-retry";
import { getEnv } from "@/lib/env";

/**
 * Every mail is written to `outbox_emails` first (PLAN 2.1, 5.7):
 * - SMTP_HOST blank: the row stays `dev` and is read at /dev/mailbox;
 *   nothing leaves the machine.
 * - SMTP_HOST set: the row is `queued` until the server has taken it (`sent`)
 *   or there is no point in trying again (`failed`, with the error).
 *
 * Mails are queued inside the transaction that causes them and delivered
 * after it: no mail about something that was rolled back. One that could not
 * leave right away stays `queued` and is tried again by `npm run jobs`,
 * with longer and longer waits (src/lib/domain/mail-retry.ts).
 *
 * Sending takes as long as the mail server likes, so nothing is locked and
 * no database connection is held meanwhile. A process claims the mail first:
 * it counts the attempt and sets the time before which nobody else touches
 * it. If the process dies, that time passes and the mail is due again.
 */

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Not worth sending after this time. */
  expiresAt?: Date;
};

/** Each step: connecting, the greeting, every answer after that. */
const STEP_TIMEOUT_MS = 10_000;
/** The whole attempt, also with a server that answers one byte at a time. */
const ATTEMPT_TIMEOUT_MS = 60_000;

let transporter: Transporter | undefined;

async function smtpTransporter(): Promise<Transporter> {
  if (transporter) return transporter;
  const env = getEnv();
  const nodemailer = await import("nodemailer");
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth:
      env.SMTP_USER && env.SMTP_PASS
        ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
        : undefined,
    dnsTimeout: STEP_TIMEOUT_MS,
    connectionTimeout: STEP_TIMEOUT_MS,
    greetingTimeout: STEP_TIMEOUT_MS,
    socketTimeout: STEP_TIMEOUT_MS,
  });
  return transporter;
}

/** Writes the mail to the outbox without sending it. Returns its id. */
export async function queueMail(
  message: MailMessage,
  executor: DbOrTx = db,
): Promise<number> {
  const [inserted] = await executor
    .insert(outboxEmails)
    .values({
      to: message.to.slice(0, 191),
      subject: message.subject.slice(0, 255),
      html: message.html,
      text: message.text,
      status: getEnv().SMTP_HOST ? "queued" : "dev",
      expiresAt: message.expiresAt ?? null,
    })
    .$returningId();
  if (!inserted) throw new Error("outbox insert returned no id");
  return inserted.id;
}

type Mail = typeof outboxEmails.$inferSelect;

type Attempt = {
  /**
   * - `kept`: did not go out this time, stays queued.
   * - `skipped`: not due, already done, or someone else is at it.
   */
  outcome: "sent" | "failed" | "kept" | "skipped";
  /** The next mail would fare no better right now. */
  unreachable?: boolean;
};

const isDue = (now: Date) =>
  or(isNull(outboxEmails.nextAttemptAt), lte(outboxEmails.nextAttemptAt, now));

/**
 * Changes a queued mail unless another attempt has started since it was
 * read: `attempts` only ever goes up, so it tells one attempt from the next.
 */
async function change(
  mail: Pick<Mail, "id" | "attempts">,
  fields: Partial<typeof outboxEmails.$inferInsert>,
): Promise<boolean> {
  const [result] = await db
    .update(outboxEmails)
    .set(fields)
    .where(
      and(
        eq(outboxEmails.id, mail.id),
        eq(outboxEmails.status, "queued"),
        eq(outboxEmails.attempts, mail.attempts),
      ),
    );
  return result.affectedRows === 1;
}

/** Gives the mail up. Only the id is logged: the body may hold a reset link. */
async function giveUp(mail: Mail, error: string): Promise<Attempt> {
  const changed = await change(mail, {
    status: "failed",
    nextAttemptAt: null,
    error: error.slice(0, 1000),
  });
  if (!changed) return { outcome: "skipped" };
  console.error(`[mail] outbox #${mail.id} given up`);
  return { outcome: "failed" };
}

/** Makes one attempt at one mail, if it is due and nobody else is at it. */
async function deliver(id: number): Promise<Attempt> {
  const env = getEnv();
  const now = new Date();
  const [found] = await db
    .select()
    .from(outboxEmails)
    .where(
      and(
        eq(outboxEmails.id, id),
        eq(outboxEmails.status, "queued"),
        isDue(now),
      ),
    );
  if (!found) return { outcome: "skipped" };
  if (!env.SMTP_HOST) {
    // Queued while SMTP was configured, which it no longer is.
    await change(found, { status: "dev", nextAttemptAt: null, error: null });
    return { outcome: "skipped" };
  }
  if (found.expiresAt !== null && found.expiresAt <= now) {
    return giveUp(
      found,
      found.error ?? "Not sent in time, the link in it has expired",
    );
  }
  if (found.attempts >= MAIL_MAX_ATTEMPTS) {
    // The process died during the last attempt.
    return giveUp(found, found.error ?? "Interrupted on every attempt");
  }

  const mail = { ...found, attempts: found.attempts + 1 };
  const claimed = await change(found, {
    attempts: mail.attempts,
    nextAttemptAt: new Date(now.getTime() + MAIL_LEASE_MS),
  });
  if (!claimed) return { outcome: "skipped" };

  try {
    const smtp = await smtpTransporter();
    await smtp.sendMail({
      from: env.MAIL_FROM,
      to: mail.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const failure = mailFailure(error as MailError);
    const unreachable = failure === "unreachable";
    const retryAt =
      failure === "refused" ? null : nextMailAttempt(mail.attempts, new Date());
    if (retryAt === null) {
      return { ...(await giveUp(mail, reason)), unreachable };
    }
    await change(mail, {
      nextAttemptAt: retryAt,
      error: reason.slice(0, 1000),
    });
    console.error(
      `[mail] outbox #${id} not sent, attempt ${mail.attempts} of ${MAIL_MAX_ATTEMPTS}`,
    );
    return { outcome: "kept", unreachable };
  }
  // Whoever took over meanwhile: it is sent, nobody has to send it again.
  await db
    .update(outboxEmails)
    .set({
      status: "sent",
      sentAt: new Date(),
      nextAttemptAt: null,
      error: null,
    })
    .where(eq(outboxEmails.id, id));
  return { outcome: "sent" };
}

/**
 * Sends the mails one after the other, right after they were queued; never
 * throws. What does not go out is left to `npm run jobs`.
 */
export async function deliverMails(ids: ReadonlyArray<number>): Promise<void> {
  if (!getEnv().SMTP_HOST) return;
  for (const id of ids) {
    try {
      if ((await deliver(id)).unreachable) return;
    } catch {
      console.error(`[mail] outbox #${id} could not be processed`);
    }
  }
}

/**
 * Everything that is due in the outbox, oldest first (`npm run jobs`).
 * `failed`: given up in this run. `waiting`: still in the outbox after it.
 */
export async function deliverQueuedMails(limit = 200): Promise<{
  sent: number;
  failed: number;
  waiting: number;
}> {
  const due = await db
    .select({ id: outboxEmails.id })
    .from(outboxEmails)
    .where(and(eq(outboxEmails.status, "queued"), isDue(new Date())))
    .orderBy(asc(outboxEmails.createdAt), asc(outboxEmails.id))
    .limit(limit);
  const result = { sent: 0, failed: 0 };
  for (const { id } of due) {
    const { outcome, unreachable } = await deliver(id);
    if (outcome === "sent" || outcome === "failed") result[outcome] += 1;
    if (unreachable) break;
  }
  const waiting = await db.$count(
    outboxEmails,
    eq(outboxEmails.status, "queued"),
  );
  return { ...result, waiting };
}
