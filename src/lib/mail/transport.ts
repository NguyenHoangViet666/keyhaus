import "server-only";

import { and, asc, eq } from "drizzle-orm";
import type { Transporter } from "nodemailer";

import { db } from "@/lib/db/client";
import { outboxEmails } from "@/lib/db/schema";
import { withTransaction, type DbOrTx } from "@/lib/db/tx";
import type { OutboxEmailStatus } from "@/lib/domain/enums";
import { getEnv } from "@/lib/env";

/**
 * Every mail is written to `outbox_emails` first (PLAN 2.1, 5.7):
 * - SMTP_HOST blank: the row stays `dev` and is read at /dev/mailbox;
 *   nothing leaves the machine.
 * - SMTP_HOST set: the row is `queued`, sent with nodemailer, then marked
 *   `sent` or `failed` (with the transport error, never the credentials).
 *
 * Order mails are queued inside the transaction that changes the order and
 * delivered after it: no mail about something that was rolled back, and one
 * that could not leave right away is picked up by `npm run jobs`.
 */

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type MailReceipt = { id: number; status: OutboxEmailStatus };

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
    })
    .$returningId();
  if (!inserted) throw new Error("outbox insert returned no id");
  return inserted.id;
}

/**
 * Sends one queued mail. The row stays locked meanwhile, so a request and
 * the job never send it twice. null: nothing to do, or someone else is at it.
 */
async function deliver(id: number): Promise<OutboxEmailStatus | null> {
  const env = getEnv();
  return withTransaction(async (tx) => {
    const [mail] = await tx
      .select()
      .from(outboxEmails)
      .where(and(eq(outboxEmails.id, id), eq(outboxEmails.status, "queued")))
      .for("update", { skipLocked: true });
    if (!mail) return null;

    const settle = async (
      status: OutboxEmailStatus,
      fields: { sentAt?: Date; error: string | null },
    ) => {
      await tx
        .update(outboxEmails)
        .set({ status, ...fields })
        .where(eq(outboxEmails.id, id));
      return status;
    };
    // Queued while SMTP was configured, which it no longer is.
    if (!env.SMTP_HOST) return settle("dev", { error: null });
    try {
      const smtp = await smtpTransporter();
      await smtp.sendMail({
        from: env.MAIL_FROM,
        to: mail.to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      // Log the outbox id only: the message body may contain a reset link.
      console.error(`[mail] outbox #${id} failed to send`);
      return settle("failed", { error: reason.slice(0, 1000) });
    }
    return settle("sent", { sentAt: new Date(), error: null });
  });
}

/** Sends queued mails one after the other; never throws. */
export async function deliverMails(ids: ReadonlyArray<number>): Promise<void> {
  if (!getEnv().SMTP_HOST) return;
  for (const id of ids) {
    try {
      await deliver(id);
    } catch {
      console.error(`[mail] outbox #${id} could not be processed`);
    }
  }
}

/** Everything still waiting in the outbox, oldest first (`npm run jobs`). */
export async function deliverQueuedMails(limit = 200): Promise<{
  sent: number;
  failed: number;
}> {
  const waiting = await db
    .select({ id: outboxEmails.id })
    .from(outboxEmails)
    .where(eq(outboxEmails.status, "queued"))
    .orderBy(asc(outboxEmails.createdAt), asc(outboxEmails.id))
    .limit(limit);
  const result = { sent: 0, failed: 0 };
  for (const { id } of waiting) {
    const status = await deliver(id);
    if (status === "sent" || status === "failed") result[status] += 1;
  }
  return result;
}

/** Queues a mail and sends it right away. */
export async function sendMail(message: MailMessage): Promise<MailReceipt> {
  const id = await queueMail(message);
  if (!getEnv().SMTP_HOST) return { id, status: "dev" };
  return { id, status: (await deliver(id)) ?? "queued" };
}
