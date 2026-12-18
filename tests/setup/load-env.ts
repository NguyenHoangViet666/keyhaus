import { createRequire } from "node:module";

// Load .env / .env.test the same way Next.js does (NODE_ENV is "test" under Vitest,
// so .env.local is skipped). `@next/env` is CommonJS, hence createRequire.
const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env") as typeof import("@next/env");

loadEnvConfig(process.cwd());
