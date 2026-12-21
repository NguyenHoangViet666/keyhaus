import "server-only";

import { compare, hash } from "bcryptjs";

/** PLAN 5.1 / 7.2: bcrypt with cost 12. */
export const BCRYPT_COST = 12;

/**
 * A valid cost-12 hash of a random throwaway string. Comparing against it
 * when the email does not exist makes "unknown email" take as long as
 * "wrong password", so response times do not reveal accounts (PLAN 7.2).
 */
const DUMMY_HASH =
  "$2b$12$g5gAFZvhtYcDxspx6f8IFO913TIl4pdrKlV3Pyk8HshMXpAwc7e2K";

export function hashPassword(password: string): Promise<string> {
  return hash(password, BCRYPT_COST);
}

/**
 * Checks `password` against `passwordHash`. With no hash (unknown user) it
 * still runs a full bcrypt comparison and returns false.
 */
export async function verifyPassword(
  password: string,
  passwordHash: string | null | undefined,
): Promise<boolean> {
  if (!passwordHash) {
    await compare(password, DUMMY_HASH);
    return false;
  }
  try {
    return await compare(password, passwordHash);
  } catch {
    // Malformed hash in the database: treat as a mismatch, never as a match.
    return false;
  }
}
