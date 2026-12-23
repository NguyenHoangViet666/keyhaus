import "server-only";

import { auditLogs } from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tx";
import type {
  AuditAction,
  AuditEntity,
  FieldChanges,
} from "@/lib/domain/audit";
import type { UserRole } from "@/lib/domain/enums";

/** Who does something in the admin, and from where. */
export type AdminActor = { id: number; role: UserRole; ip: string };

/**
 * One line of the audit log (PLAN 5.7). Takes a transaction on purpose: the
 * entry exists exactly when the change it describes does. Build `changes`
 * with `diffFields`, which drops passwords, hashes and tokens.
 */
export async function audit(
  tx: Tx,
  actor: AdminActor,
  entry: {
    action: AuditAction;
    entityType: AuditEntity;
    entityId: number | string;
    changes: FieldChanges;
  },
  now: Date,
): Promise<void> {
  await tx.insert(auditLogs).values({
    actorId: actor.id,
    action: entry.action,
    entityType: entry.entityType,
    entityId: String(entry.entityId),
    changes: entry.changes,
    ip: actor.ip,
    createdAt: now,
  });
}
