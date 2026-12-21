import "server-only";

import { eq } from "drizzle-orm";
import type { Transporter } from "nodemailer";

import { db } from "@/lib/db/client";
import { outboxEmails } from "@/lib/db/schema";
import type { OutboxEmailStatus } from "@/lib/domain/enums";
import { getEnv } from "@/lib/env";

/**
 * Every mail is written to `outbox_emails` first (PLAN 2.1, 5.7):
 * - SMTP_HOST blank: the row stays `dev` and is read at /dev/mailbox;
 *   nothing leaves the machine.
 * - SMTP_HOST set: the row is `queued`, sent with nodemailer, then marked
 *   `sent` or `failed` (with the transport error, never the credentials).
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

export async function sendMail(message: MailMessage): Promise<MailReceipt> {
  const env = getEnv();
  const viaSmtp = Boolean(env.SMTP_HOST);
  const [inserted] = await db
    .insert(outboxEmails)
    .values({
      to: message.to.slice(0, 191),
      subject: message.subject.slice(0, 255),
      html: message.html,
      text: message.text,
      status: viaSmtp ? "queued" : "dev",
    })
    .$returningId();
  if (!inserted) throw new Error("outbox insert returned no id");
  const id = inserted.id;
  if (!viaSmtp) return { id, status: "dev" };

  try {
    const smtp = await smtpTransporter();
    await smtp.sendMail({
      from: env.MAIL_FROM,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
    await db
      .update(outboxEmails)
      .set({ status: "sent", sentAt: new Date(), error: null })
      .where(eq(outboxEmails.id, id));
    return { id, status: "sent" };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    // Log the outbox id only: the message body may contain a reset link.
    console.error(`[mail] outbox #${id} failed to send`);
    await db
      .update(outboxEmails)
      .set({ status: "failed", error: reason.slice(0, 1000) })
      .where(eq(outboxEmails.id, id));
    return { id, status: "failed" };
  }
}
