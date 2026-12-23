import type { UserRole } from "../domain/enums";

/**
 * The signed-in user as the rest of the app sees it (PLAN 3.2, 7.4).
 * Never contains the password hash or lock state; safe to pass to client
 * components field by field.
 */
export type UserDTO = {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  pointsBalance: number;
  emailVerified: boolean;
  createdAt: Date;
};

export type Session = {
  /** SHA-256 of the cookie token (`sessions.id`). */
  id: string;
  userId: number;
  expiresAt: Date;
};

export const STAFF_ROLES = [
  "staff",
  "admin",
] as const satisfies ReadonlyArray<UserRole>;

/** Products, promotions, people, log and exports (PLAN 7.5). */
export const ADMIN_ONLY = [
  "admin",
] as const satisfies ReadonlyArray<UserRole>;

/** Who is asking: stored on sessions, used by the login rate limit. */
export type RequestMeta = { ip: string; userAgent: string | null };
