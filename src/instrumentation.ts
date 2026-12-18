/**
 * Runs once when a Next.js server instance starts.
 * Validating the environment here makes a missing/invalid variable fail at boot
 * instead of on the first request that happens to read it (PLAN section 4).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("./lib/env");
    getEnv();
  }
}
