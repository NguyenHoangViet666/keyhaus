import { loadEnvConfig } from "@next/env";

// Scripts run outside Next.js: load .env the same way Next does.
// Imported for its side effect, before anything that reads the environment.
loadEnvConfig(process.cwd());
