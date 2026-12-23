import {
  char,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";

import { OUTBOX_EMAIL_STATUSES } from "../../domain/enums";
import { createdAt, dateTime, fk, id, timestamps } from "./columns";
import { users } from "./users";

// PLAN 5.7: system tables, plus `wards` from PLAN 6.8.

/** `{ field: [old, new] }` */
export type AuditChanges = Record<string, [unknown, unknown]>;

/** Append-only record of every admin/staff action. */
export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: id(),
    /** null only for system jobs. */
    actorId: fk("actor_id").references(() => users.id),
    /** e.g. `product.update`, `order.status_change`. */
    action: varchar("action", { length: 60 }).notNull(),
    entityType: varchar("entity_type", { length: 40 }).notNull(),
    entityId: varchar("entity_id", { length: 64 }).notNull(),
    changes: json("changes").$type<AuditChanges>(),
    ip: varchar("ip", { length: 45 }),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_logs_entity_idx").on(t.entityType, t.entityId),
    index("audit_logs_actor_created_idx").on(t.actorId, t.createdAt),
    index("audit_logs_created_at_idx").on(t.createdAt),
  ],
);

/** Outgoing mail. With no SMTP configured rows stay here as `dev` (see /dev/mailbox). */
export const outboxEmails = mysqlTable(
  "outbox_emails",
  {
    id: id(),
    to: varchar("to", { length: 191 }).notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    html: text("html").notNull(),
    text: text("text").notNull(),
    status: mysqlEnum("status", OUTBOX_EMAIL_STATUSES)
      .notNull()
      .default("queued"),
    /** Times someone started to send it. Also tells whose attempt is the last. */
    attempts: int("attempts", { unsigned: true }).notNull().default(0),
    /**
     * Not to be touched before this time; null = right away. Set to the end
     * of the lease while a process sends it, then to the next attempt.
     */
    nextAttemptAt: dateTime("next_attempt_at"),
    /** Pointless after this time (a reset link that no longer works). */
    expiresAt: dateTime("expires_at"),
    /** Why the last attempt failed. Never the credentials, never the body. */
    error: text("error"),
    sentAt: dateTime("sent_at"),
    ...timestamps(),
  },
  (t) => [index("outbox_emails_status_created_idx").on(t.status, t.createdAt)],
);

/**
 * Wards/communes (PLAN 6.8). Empty by default: filled only by
 * `scripts/import-wards.ts` from a CSV. When it has rows for a province, the
 * address form can switch the ward input to a combobox.
 *
 * No unique index on (province_code, name): the column collation
 * (utf8mb4_unicode_ci) ignores accents, so "Hà" and "Hạ" would collide.
 * The import script de-duplicates on the exact name instead.
 */
export const wards = mysqlTable(
  "wards",
  {
    id: id(),
    provinceCode: char("province_code", { length: 4 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    ...timestamps(),
  },
  (t) => [index("wards_province_name_idx").on(t.provinceCode, t.name)],
);
