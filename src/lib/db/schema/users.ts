import {
  boolean,
  char,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

import { USER_ROLES } from "../../domain/enums";
import { createdAt, dateTime, fk, id, timestamps } from "./columns";

// PLAN 5.1: users and authentication.

export const users = mysqlTable(
  "users",
  {
    id: id(),
    /** Always stored lowercase. */
    email: varchar("email", { length: 191 }).notNull(),
    /** bcrypt, cost 12. Never leaves the server. */
    passwordHash: varchar("password_hash", { length: 100 }).notNull(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    phone: varchar("phone", { length: 20 }),
    role: mysqlEnum("role", USER_ROLES).notNull().default("customer"),
    /** Cached balance. Source of truth is `point_ledger`. */
    pointsBalance: int("points_balance", { unsigned: true })
      .notNull()
      .default(0),
    emailVerifiedAt: dateTime("email_verified_at"),
    lockedAt: dateTime("locked_at"),
    lastLoginAt: dateTime("last_login_at"),
    ...timestamps(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

export const sessions = mysqlTable(
  "sessions",
  {
    /** SHA-256 (hex) of the session token. The raw token only lives in the cookie. */
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: fk("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: dateTime("expires_at").notNull(),
    ip: varchar("ip", { length: 45 }),
    userAgent: varchar("user_agent", { length: 255 }),
    ...timestamps(),
  },
  (t) => [
    index("sessions_user_id_idx").on(t.userId),
    index("sessions_expires_at_idx").on(t.expiresAt),
  ],
);

export const passwordResetTokens = mysqlTable(
  "password_reset_tokens",
  {
    id: id(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    userId: fk("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: dateTime("expires_at").notNull(),
    usedAt: dateTime("used_at"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("password_reset_tokens_token_hash_unique").on(t.tokenHash),
    index("password_reset_tokens_user_id_idx").on(t.userId),
  ],
);

/** Append-only log used by the login rate limit (PLAN 7.3). */
export const loginAttempts = mysqlTable(
  "login_attempts",
  {
    id: id(),
    email: varchar("email", { length: 191 }).notNull(),
    ip: varchar("ip", { length: 45 }).notNull(),
    /** null while the password is being compared. */
    success: boolean("success"),
    createdAt: createdAt(),
  },
  (t) => [
    index("login_attempts_email_created_idx").on(t.email, t.createdAt),
    index("login_attempts_ip_created_idx").on(t.ip, t.createdAt),
  ],
);

/** Address book. Max 10 per user and exactly one default: enforced in code. */
export const addresses = mysqlTable(
  "addresses",
  {
    id: id(),
    userId: fk("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    recipientName: varchar("recipient_name", { length: 120 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    /** Code from `src/lib/geo/provinces.ts` (34 provinces since 2025-07-01). */
    provinceCode: char("province_code", { length: 4 }).notNull(),
    /** Ward / commune, typed by hand (PLAN 6.8). */
    ward: varchar("ward", { length: 120 }).notNull(),
    street: varchar("street", { length: 255 }).notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    ...timestamps(),
  },
  (t) => [index("addresses_user_id_idx").on(t.userId)],
);
