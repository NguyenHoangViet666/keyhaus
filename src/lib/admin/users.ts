import "server-only";

import { asc, eq, inArray, or } from "drizzle-orm";

import { audit, type AdminActor } from "@/lib/audit";
import { deleteUserSessions } from "@/lib/auth/session";
import { pointLedger, users } from "@/lib/db/schema";
import { withTransaction, type Tx } from "@/lib/db/tx";
import type { AuditAction, FieldChanges } from "@/lib/domain/audit";
import {
  staffChangeProblem,
  type StaffChange,
} from "@/lib/domain/people-admin";
import { ORDER_TX } from "@/lib/orders/locks";
import type {
  AdjustPointsInput,
  ChangeRoleInput,
  LockUserInput,
} from "@/lib/validation/admin/users";

import { fieldRefusal, Refusal } from "./refusal";

/**
 * Roles, locks and points of accounts (PLAN 7.5).
 *
 * The rules look at every admin, so every change locks all of them: of two
 * admins who demote each other in the same moment, the second one waits, then
 * finds that they are no longer an admin.
 */
async function lockForStaffChange(
  tx: Tx,
  actor: AdminActor,
  id: number,
  change: StaffChange,
) {
  const ids = await tx
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.role, "admin"), eq(users.id, id)));
  // By primary key, lowest first; a scan for `role` would touch everybody.
  const rows = await tx
    .select({ id: users.id, role: users.role, lockedAt: users.lockedAt })
    .from(users)
    .where(
      inArray(
        users.id,
        ids.map((row) => row.id),
      ),
    )
    .orderBy(asc(users.id))
    .for("update");
  const target = rows.find((row) => row.id === id);
  if (!target) throw new Refusal("Không có tài khoản này.");
  const problem = staffChangeProblem({
    actorId: actor.id,
    target,
    activeAdminIds: rows
      .filter((row) => row.role === "admin" && row.lockedAt === null)
      .map((row) => row.id),
    change,
  });
  if (problem) throw new Refusal(problem);
  return target;
}

const auditUser = (
  tx: Tx,
  actor: AdminActor,
  action: AuditAction,
  id: number,
  changes: FieldChanges,
  now: Date,
) =>
  audit(tx, actor, { action, entityType: "user", entityId: id, changes }, now);

export function changeRole(
  actor: AdminActor,
  { id, role }: ChangeRoleInput,
  now: Date,
): Promise<void> {
  return withTransaction(async (tx) => {
    const target = await lockForStaffChange(tx, actor, id, {
      kind: "role",
      role,
    });
    if (target.role === role) return;
    await tx
      .update(users)
      .set({ role, updatedAt: now })
      .where(eq(users.id, id));
    // Roles are read from the database on every request anyway; signing out
    // also clears the pages this person still has open.
    await deleteUserSessions(id, {}, tx);
    await auditUser(
      tx,
      actor,
      "user.role_change",
      id,
      { role: [target.role, role] },
      now,
    );
  }, ORDER_TX);
}

export function lockAccount(
  actor: AdminActor,
  { id, reason }: LockUserInput,
  now: Date,
): Promise<void> {
  return withTransaction(async (tx) => {
    const target = await lockForStaffChange(tx, actor, id, { kind: "lock" });
    if (target.lockedAt) throw new Refusal("Tài khoản này đã khóa rồi.");
    await tx
      .update(users)
      .set({ lockedAt: now, updatedAt: now })
      .where(eq(users.id, id));
    await deleteUserSessions(id, {}, tx);
    await auditUser(
      tx,
      actor,
      "user.lock",
      id,
      { locked_at: [null, now.toISOString()], reason: [null, reason] },
      now,
    );
  }, ORDER_TX);
}

export function unlockAccount(
  actor: AdminActor,
  id: number,
  now: Date,
): Promise<void> {
  return withTransaction(async (tx) => {
    const target = await lockForStaffChange(tx, actor, id, { kind: "unlock" });
    if (!target.lockedAt) throw new Refusal("Tài khoản này không bị khóa.");
    await tx
      .update(users)
      .set({ lockedAt: null, updatedAt: now })
      .where(eq(users.id, id));
    await auditUser(
      tx,
      actor,
      "user.unlock",
      id,
      { locked_at: [target.lockedAt.toISOString(), null] },
      now,
    );
  }, ORDER_TX);
}

/** The note is shown to the customer in their points history. */
export function adjustPoints(
  actor: AdminActor,
  { id, delta, note }: AdjustPointsInput,
  now: Date,
): Promise<{ balance: number }> {
  return withTransaction(async (tx) => {
    const [user] = await tx
      .select({ balance: users.pointsBalance })
      .from(users)
      .where(eq(users.id, id))
      .for("update");
    if (!user) throw new Refusal("Không có tài khoản này.");
    const balance = user.balance + delta;
    if (balance < 0) {
      throw fieldRefusal(
        "delta",
        `Ví chỉ có ${user.balance.toLocaleString("vi-VN")} điểm`,
      );
    }
    await tx
      .update(users)
      .set({ pointsBalance: balance, updatedAt: now })
      .where(eq(users.id, id));
    await tx.insert(pointLedger).values({
      userId: id,
      delta,
      reason: "admin_adjust",
      note,
      balanceAfter: balance,
      createdAt: now,
    });
    await auditUser(
      tx,
      actor,
      "user.points_adjust",
      id,
      { points_balance: [user.balance, balance], note: [null, note] },
      now,
    );
    return { balance };
  }, ORDER_TX);
}
