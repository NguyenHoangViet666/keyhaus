import "server-only";

import { desc, eq } from "drizzle-orm";

import { db } from "@/lib/db/client";
import { outboxEmails } from "@/lib/db/schema";
import type { OutboxEmailStatus } from "@/lib/domain/enums";

/**
 * Reads `outbox_emails` for /dev/mailbox (PLAN 2.1, 13). Never cached: mail
 * written a second ago must show up. Refuses to run in production, on top of
 * the /dev layout returning 404 there.
 */

export type OutboxSummary = {
  id: number;
  to: string;
  subject: string;
  status: OutboxEmailStatus;
  createdAt: Date;
};

export type OutboxEmail = OutboxSummary & {
  html: string;
  text: string;
  error: string | null;
  sentAt: Date | null;
};

function assertDevelopment(): void {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The dev mailbox is not available in production.");
  }
}

export async function listOutboxEmails(limit = 50): Promise<OutboxSummary[]> {
  assertDevelopment();
  return db
    .select({
      id: outboxEmails.id,
      to: outboxEmails.to,
      subject: outboxEmails.subject,
      status: outboxEmails.status,
      createdAt: outboxEmails.createdAt,
    })
    .from(outboxEmails)
    .orderBy(desc(outboxEmails.id))
    .limit(limit);
}

export async function getOutboxEmail(id: number): Promise<OutboxEmail | null> {
  assertDevelopment();
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const [row] = await db
    .select({
      id: outboxEmails.id,
      to: outboxEmails.to,
      subject: outboxEmails.subject,
      status: outboxEmails.status,
      createdAt: outboxEmails.createdAt,
      html: outboxEmails.html,
      text: outboxEmails.text,
      error: outboxEmails.error,
      sentAt: outboxEmails.sentAt,
    })
    .from(outboxEmails)
    .where(eq(outboxEmails.id, id))
    .limit(1);
  return row ?? null;
}
