import { loginAction } from "@/lib/actions/auth";
import type { AdminActor } from "@/lib/audit";

import { form, redirectOf, switchBrowser } from "./next-request";
import { query, scalar } from "./test-db";
import { TEST_PASSWORD } from "./users";

/** Accounts every seeded test database has. */
export const ACCOUNTS = {
  admin: "admin@keyhaus.local",
  staff: "staff@keyhaus.local",
  customer: "khach@keyhaus.local",
} as const;
export type AccountName = keyof typeof ACCOUNTS;

export const idOf = (email: string): Promise<number> =>
  scalar("SELECT id FROM users WHERE email = ?", [email]);

/** Actor for services that are called without a request. */
export const actorFor = async (name: AccountName): Promise<AdminActor> => ({
  id: await idOf(ACCOUNTS[name]),
  role: name,
  ip: "203.0.113.10",
});

/** Signs in with the real action, in a browser of its own. */
export async function signInAs(email: string): Promise<void> {
  switchBrowser(email);
  await redirectOf(loginAction(null, form({ email, password: TEST_PASSWORD })));
}

export type AuditEntry = {
  actorId: number;
  action: string;
  entityType: string;
  entityId: string;
  changes: Record<string, [unknown, unknown]>;
  ip: string;
};

/** Audit entries written by the test, oldest first. */
export async function auditSince(lastId: number): Promise<AuditEntry[]> {
  return query<AuditEntry>(
    `SELECT actor_id AS actorId, action, entity_type AS entityType,
        entity_id AS entityId, changes, ip
      FROM audit_logs WHERE id > ? ORDER BY id`,
    [lastId],
  );
}

export const lastAuditId = (): Promise<number> =>
  scalar("SELECT COALESCE(MAX(id), 0) FROM audit_logs");

/** Runs something and returns the audit entries it wrote. */
export async function auditOf(run: () => Promise<unknown>) {
  const before = await lastAuditId();
  await run();
  return auditSince(before);
}

/** Mails queued since `lastId`, oldest first. */
export const mailsSince = (lastId: number) =>
  query<{
    id: number;
    to: string;
    subject: string;
    html: string;
    text: string;
  }>(
    "SELECT id, `to`, subject, html, text FROM outbox_emails WHERE id > ? ORDER BY id",
    [lastId],
  );

export const lastMailId = (): Promise<number> =>
  scalar("SELECT COALESCE(MAX(id), 0) FROM outbox_emails");
