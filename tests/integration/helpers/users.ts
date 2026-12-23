import { hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import type { UserRole } from "@/lib/domain/enums";

export const TEST_PASSWORD = "KeyHaus@123";

/** bcrypt is slow on purpose: hash the shared password once per file. */
let testPasswordHash: Promise<string> | undefined;

function hashOf(password: string): Promise<string> {
  if (password !== TEST_PASSWORD) return hashPassword(password);
  return (testPasswordHash ??= hashPassword(password));
}

/** Inserts an account directly (bcrypt cost 12, like the seed). Returns its id. */
export async function createTestUser(input: {
  email: string;
  role?: UserRole;
  fullName?: string;
  password?: string;
  locked?: boolean;
}): Promise<number> {
  const [row] = await db
    .insert(users)
    .values({
      email: input.email,
      passwordHash: await hashOf(input.password ?? TEST_PASSWORD),
      fullName: input.fullName ?? "Khách Kiểm Thử",
      role: input.role ?? "customer",
      lockedAt: input.locked ? new Date() : null,
    })
    .$returningId();
  if (!row) throw new Error("user insert returned no id");
  return row.id;
}
