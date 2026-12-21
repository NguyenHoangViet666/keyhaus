import "server-only";

import { createHash, randomBytes } from "node:crypto";

/**
 * Secrets handed to the browser (session cookie, password reset link).
 * Only their SHA-256 is stored, so a leaked database cannot be replayed
 * (PLAN 5.1, 7.1).
 */

/** 32 random bytes, base64url: 43 URL-safe characters. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Hex SHA-256 (64 characters), the value stored in the database. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
