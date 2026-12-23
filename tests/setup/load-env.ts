import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

import { assertTestDatabase, databaseNameFromUrl } from "@/lib/db/safety";

// Load .env / .env.test the same way Next.js does (NODE_ENV is "test" under Vitest,
// so .env.local is skipped). `@next/env` is CommonJS, hence createRequire.
const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env") as typeof import("@next/env");

loadEnvConfig(process.cwd());

// Integration tests exercise the real app code (src/lib/db/client.ts reads
// DATABASE_URL), so point it at the dedicated test database, and refuse to
// run at all if that database is not a `keyhaus*_test` one.
const testUrl = process.env.DATABASE_URL_TEST;
if (!testUrl) {
  throw new Error(
    "DATABASE_URL_TEST is not set. Copy .env.example to .env first.",
  );
}
assertTestDatabase(databaseNameFromUrl(testUrl));
process.env.DATABASE_URL = testUrl;

// Uploads made by tests never land in the folder of the app.
process.env.UPLOAD_DIR = path.join(tmpdir(), "keyhaus-test-uploads");
