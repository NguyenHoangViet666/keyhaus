import "server-only";

import { and, desc, eq, gte, lt, or } from "drizzle-orm";

import { db } from "@/lib/db/client";
import { outboxEmails } from "@/lib/db/schema";

/**
 * Mails the customers did not get, for the dashboard. Who and what about
 * only: a body may hold a password reset link.
 */

const HOUR = 3_600_000;
export const MAIL_FAILED_DAYS = 7;

export type MailHealthDTO = {
  /** Given up in the last days. */
  failed: number;
  /** Still waiting after an hour: the server is down, or no job runs. */
  waiting: number;
  latest: Array<{
    id: number;
    to: string;
    subject: string;
    failed: boolean;
    queuedAt: number;
  }>;
};

export async function getMailHealth(now: Date): Promise<MailHealthDTO> {
  const failed = and(
    eq(outboxEmails.status, "failed"),
    gte(
      outboxEmails.createdAt,
      new Date(now.getTime() - MAIL_FAILED_DAYS * 24 * HOUR),
    ),
  );
  const waiting = and(
    eq(outboxEmails.status, "queued"),
    lt(outboxEmails.createdAt, new Date(now.getTime() - HOUR)),
  );
  const [failedCount, waitingCount, latest] = await Promise.all([
    db.$count(outboxEmails, failed),
    db.$count(outboxEmails, waiting),
    db
      .select({
        id: outboxEmails.id,
        to: outboxEmails.to,
        subject: outboxEmails.subject,
        status: outboxEmails.status,
        createdAt: outboxEmails.createdAt,
      })
      .from(outboxEmails)
      .where(or(failed, waiting))
      .orderBy(desc(outboxEmails.id))
      .limit(5),
  ]);
  return {
    failed: failedCount,
    waiting: waitingCount,
    latest: latest.map(({ status, createdAt, ...mail }) => ({
      ...mail,
      failed: status === "failed",
      queuedAt: createdAt.getTime(),
    })),
  };
}
