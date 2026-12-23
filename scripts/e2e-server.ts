/**
 * npm run e2e:server
 *
 * The shop the E2E tests visit (PLAN 12.3): wipes and seeds `keyhaus_e2e`,
 * builds the app against it, then serves the build on its own port.
 * Playwright starts and stops this by itself (playwright.config.ts).
 */
import "./lib/load-e2e-env";

import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

import mysql from "mysql2/promise";

import { closeDb } from "@/lib/db/client";
import { currentDatabaseName, resetDatabase } from "@/lib/db/reset";
import { assertE2eDatabase } from "@/lib/db/safety";

import { E2E_DATABASE_URL, E2E_PORT } from "../tests/e2e/support/config";
import { runSeed } from "./seed/index";

const CREATE_DATABASE = path.join(
  process.cwd(),
  "docker/mysql/init/02-create-e2e-database.sql",
);
/** Root password of docker-compose.yml, a server for development only. */
const DEV_ROOT_PASSWORD = "keyhaus_root";

/**
 * A MySQL volume runs the files in docker/mysql/init only when it is new. An
 * older one lacks `keyhaus_e2e`: run the same file once, nothing else in the
 * volume changes. Only on this machine; elsewhere that is up to a person.
 */
async function ensureDatabase(): Promise<void> {
  const { hostname, port } = new URL(E2E_DATABASE_URL);
  try {
    await (await mysql.createConnection(E2E_DATABASE_URL)).end();
    return;
  } catch (error) {
    const { code } = error as { code?: string };
    const missing =
      code === "ER_DBACCESS_DENIED_ERROR" || code === "ER_BAD_DB_ERROR";
    if (!missing || !["localhost", "127.0.0.1"].includes(hostname)) throw error;
  }
  const root = await mysql.createConnection({
    host: hostname,
    port: Number(port || 3306),
    user: "root",
    password: process.env.MYSQL_ROOT_PASSWORD || DEV_ROOT_PASSWORD,
    multipleStatements: true,
    // Root has not signed in before, so MySQL sends its key first. That is
    // safe here: the connection never leaves the machine.
    allowPublicKeyRetrieval: true,
  });
  await root.query(await readFile(CREATE_DATABASE, "utf8"));
  await root.end();
  console.log("[e2e] Created the database keyhaus_e2e.");
}

async function resetShop(): Promise<void> {
  assertE2eDatabase(await currentDatabaseName());
  await resetDatabase();
  await runSeed({ writeImages: false });
  await closeDb();
}

const NEXT = createRequire(import.meta.url).resolve("next/dist/bin/next");

/** Runs a Next.js command like `npm run build` / `npm run start` would. */
function next(...args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [NEXT, ...args], {
      // Playwright shows stderr only, and Next.js explains a failed build on
      // stdout: kept until it is known whether anybody needs it.
      stdio: ["ignore", "pipe", "inherit"],
      env: { ...process.env, NODE_ENV: "production", E2E_BUILD: "1" },
    });
    const output: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => {
      process.stdout.write(chunk);
      output.push(chunk);
    });
    const stop = (signal: NodeJS.Signals) => child.kill(signal);
    process.once("SIGINT", stop).once("SIGTERM", stop);
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      process.off("SIGINT", stop).off("SIGTERM", stop);
      if (code === 0) return resolve();
      process.stderr.write(Buffer.concat(output));
      reject(new Error(`next ${args[0]} stopped (${signal ?? code})`));
    });
  });
}

async function main() {
  await ensureDatabase();
  await resetShop();
  await next("build");
  await next("start", "--port", String(E2E_PORT));
}

main().catch((error: unknown) => {
  console.error("[e2e]", error);
  process.exit(1);
});
