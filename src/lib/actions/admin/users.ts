"use server";

import type { ActionResult, FormState } from "@/lib/actions/types";
import { adminAction, formObject } from "@/lib/admin/action";
import {
  adjustPoints,
  changeRole,
  lockAccount,
  unlockAccount,
} from "@/lib/admin/users";
import { ADMIN_ONLY } from "@/lib/auth/types";
import { ROLE_LABELS } from "@/lib/domain/people-admin";
import { formatPoints } from "@/lib/domain/points";
import { recordIdSchema } from "@/lib/validation/admin/common";
import {
  adjustPointsSchema,
  changeRoleSchema,
  lockUserSchema,
} from "@/lib/validation/admin/users";

/** Accounts: admin only (PLAN 7.5). Nothing about them is cached. */

export async function changeRoleAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/users",
      schema: changeRoleSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      await changeRole(actor, input, new Date());
      return {
        data: undefined,
        message: `Vai trò mới: ${ROLE_LABELS[input.role]}.`,
      };
    },
  );
}

export async function lockUserAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/users",
      schema: lockUserSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      await lockAccount(actor, input, new Date());
      return { data: undefined, message: "Đã khóa và đăng xuất tài khoản." };
    },
  );
}

export async function unlockUserAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/users",
      schema: recordIdSchema,
      input: formObject(formData),
    },
    async ({ id }, actor) => {
      await unlockAccount(actor, id, new Date());
      return { data: undefined, message: "Đã mở khóa tài khoản." };
    },
  );
}

export async function adjustPointsAction(
  _previous: FormState,
  formData: FormData,
): Promise<ActionResult> {
  return adminAction(
    {
      roles: ADMIN_ONLY,
      path: "/admin/users",
      schema: adjustPointsSchema,
      input: formObject(formData),
    },
    async (input, actor) => {
      const { balance } = await adjustPoints(actor, input, new Date());
      return {
        data: undefined,
        message: `Ví có ${formatPoints(balance)}.`,
      };
    },
  );
}
