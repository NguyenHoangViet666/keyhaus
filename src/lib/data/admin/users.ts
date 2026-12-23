import "server-only";

import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  like,
  or,
} from "drizzle-orm";

import { db } from "@/lib/db/client";
import { orders, users } from "@/lib/db/schema";
import { USER_ROLES, type UserRole } from "@/lib/domain/enums";
import {
  choiceParam,
  textParam,
  type RawParams,
} from "@/lib/validation/admin/lists";

import { containing, pageOf, type PageOf } from "./paging";

export type UserFilters = {
  q: string;
  role: UserRole | null;
  state: "active" | "locked" | null;
};

export const readUserFilters = (params: RawParams): UserFilters => ({
  q: textParam(params.q),
  role: choiceParam(params.role, USER_ROLES),
  state: choiceParam(params.state, ["active", "locked"]),
});

export type AdminUserRow = {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  points: number;
  orders: number;
  emailVerified: boolean;
  lockedAt: number | null;
  lastLoginAt: number | null;
  createdAt: number;
};

export function listUsers(
  filters: UserFilters,
  page: number,
): Promise<PageOf<AdminUserRow>> {
  const text = containing(filters.q);
  const where = and(
    filters.q === ""
      ? undefined
      : or(
          like(users.email, text),
          like(users.fullName, text),
          like(users.phone, text),
        ),
    filters.role ? eq(users.role, filters.role) : undefined,
    filters.state === "locked" ? isNotNull(users.lockedAt) : undefined,
    filters.state === "active" ? isNull(users.lockedAt) : undefined,
  );
  return pageOf(
    page,
    () => db.$count(users, where),
    async ({ limit, offset }) => {
      // Named columns: the password hash never leaves the database.
      const rows = await db
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          phone: users.phone,
          role: users.role,
          points: users.pointsBalance,
          emailVerifiedAt: users.emailVerifiedAt,
          lockedAt: users.lockedAt,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(where)
        .orderBy(desc(users.createdAt), desc(users.id))
        .limit(limit)
        .offset(offset);
      const bought =
        rows.length === 0
          ? []
          : await db
              .select({ id: orders.userId, total: count() })
              .from(orders)
              .where(
                inArray(
                  orders.userId,
                  rows.map((row) => row.id),
                ),
              )
              .groupBy(orders.userId);
      return rows.map(({ emailVerifiedAt, ...row }) => ({
        ...row,
        orders: bought.find(({ id }) => id === row.id)?.total ?? 0,
        emailVerified: emailVerifiedAt !== null,
        lockedAt: row.lockedAt?.getTime() ?? null,
        lastLoginAt: row.lastLoginAt?.getTime() ?? null,
        createdAt: row.createdAt.getTime(),
      }));
    },
  );
}
