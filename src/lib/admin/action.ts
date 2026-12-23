import "server-only";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import type { z } from "zod";

import { fail, INVALID_INPUT, type ActionResult } from "@/lib/actions/types";
import type { AdminActor } from "@/lib/audit";
import { requireRole } from "@/lib/auth/dal";
import { clientIp } from "@/lib/auth/request-info";
import type { UserRole } from "@/lib/domain/enums";
import { fieldErrorsOf } from "@/lib/validation/common";

import { Refusal } from "./refusal";

/** The signed-in staff member behind this request (PLAN 7.5). */
export async function adminActor(
  roles: ReadonlyArray<UserRole>,
  path: string,
): Promise<AdminActor> {
  const user = await requireRole(roles, path);
  return { id: user.id, role: user.role, ip: clientIp(await headers()) };
}

/** What the form sent, without files and without Next.js' own fields. */
export const formObject = (formData: FormData): Record<string, string> =>
  Object.fromEntries(
    [...formData.entries()].flatMap(([key, value]) =>
      typeof value === "string" && !key.startsWith("$ACTION")
        ? [[key, value]]
        : [],
    ),
  );

/**
 * Frame of every admin Server Action (PLAN 3.2): zod, role, then `run`, which
 * changes the data, writes the audit log and updates cache tags.
 *
 * The role is checked before the result of the validation is told: somebody
 * without it gets the same 404 whatever they send.
 */
export async function adminAction<S extends z.ZodType, T>(
  options: {
    roles: ReadonlyArray<UserRole>;
    /** Page the action belongs to, for the way back after signing in. */
    path: string;
    schema: S;
    input: unknown;
  },
  run: (
    data: z.output<S>,
    actor: AdminActor,
  ) => Promise<{ data: T; message: string }>,
): Promise<ActionResult<T>> {
  const parsed = options.schema.safeParse(options.input);
  const actor = await adminActor(options.roles, options.path);
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    // A problem without a field of its own is the message itself.
    return fail(fieldErrors._form?.[0] ?? INVALID_INPUT, { fieldErrors });
  }
  try {
    const { data, message } = await run(parsed.data, actor);
    refresh();
    return { ok: true, data, message };
  } catch (error) {
    if (error instanceof Refusal) {
      return fail(error.message, { fieldErrors: error.fieldErrors });
    }
    throw error;
  }
}
