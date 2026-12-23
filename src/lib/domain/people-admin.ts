import type { UserRole } from "./enums";

/**
 * Who may be demoted or locked (PLAN 7.5): an admin never touches their own
 * role or lock, and at least one admin who can sign in is always left.
 */

export type StaffChange =
  { kind: "role"; role: UserRole } | { kind: "lock" } | { kind: "unlock" };

export function staffChangeProblem(input: {
  actorId: number;
  target: { id: number; role: UserRole };
  /** Ids of admins that are not locked, read under lock. */
  activeAdminIds: ReadonlyArray<number>;
  change: StaffChange;
}): string | null {
  const { actorId, target, activeAdminIds, change } = input;
  if (!activeAdminIds.includes(actorId)) {
    return "Bạn không còn quyền quản trị.";
  }
  if (target.id === actorId) {
    if (change.kind === "role") {
      return "Bạn không tự đổi vai trò của mình được. Nhờ một admin khác.";
    }
    return "Bạn không tự khóa tài khoản của mình được.";
  }
  const losesAdmin =
    change.kind === "lock" ||
    (change.kind === "role" && change.role !== "admin");
  if (losesAdmin && activeAdminIds.every((id) => id === target.id)) {
    return "Cửa hàng luôn cần ít nhất một admin đang hoạt động.";
  }
  return null;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  customer: "Khách hàng",
  staff: "Nhân viên",
  admin: "Quản trị viên",
};
