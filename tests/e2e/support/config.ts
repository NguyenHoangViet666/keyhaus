import { tmpdir } from "node:os";
import path from "node:path";

import { loadEnvConfig } from "@next/env";

import { assertE2eDatabase, databaseNameFromUrl } from "@/lib/db/safety";

/**
 * Where the E2E tests run: a port, a database and a build of their own, so
 * they never touch the shop of `npm run dev` or `npm run start`. Shared by
 * playwright.config.ts, the tests and scripts/e2e-server.ts.
 */

loadEnvConfig(process.cwd());

export const E2E_PORT = Number(process.env.E2E_PORT || 3210);
export const E2E_URL = `http://localhost:${E2E_PORT}`;

/** DATABASE_URL_E2E, else `keyhaus_e2e` on the server of DATABASE_URL. */
function readDatabaseUrl(): string {
  let url = process.env.DATABASE_URL_E2E?.trim();
  if (!url) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
    }
    const sibling = new URL(process.env.DATABASE_URL);
    sibling.pathname = "/keyhaus_e2e";
    url = sibling.href;
  }
  assertE2eDatabase(databaseNameFromUrl(url));
  return url;
}

export const E2E_DATABASE_URL = readDatabaseUrl();

/**
 * Environment of the app under test. Everything a personal `.env` could
 * change is set here: no mail leaves the machine, payments are the mock ones,
 * and shipping starts in Hưng Yên like the amounts in the tests expect.
 */
export const E2E_APP_ENV = {
  DATABASE_URL: E2E_DATABASE_URL,
  APP_URL: E2E_URL,
  SESSION_SECRET: "only-for-the-e2e-tests-0123456789abcdef",
  WAREHOUSE_PROVINCE_CODE: "HY",
  SMTP_HOST: "",
  SMTP_USER: "",
  SMTP_PASS: "",
  VNPAY_TMN_CODE: "",
  VNPAY_HASH_SECRET: "",
  VNPAY_URL: "",
  UPLOAD_MAX_MB: "2",
  UPLOAD_DIR: path.join(tmpdir(), "keyhaus-e2e-uploads"),
} as const;
