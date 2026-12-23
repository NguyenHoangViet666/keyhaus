/**
 * Runs once when a Next.js server instance starts.
 * Validating the environment here makes a missing/invalid variable fail at boot
 * instead of on the first request that happens to read it (PLAN section 4).
 * Mock payments also work in a production build (PLAN 6.11), so say it loudly.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("./lib/env");
    if (!getEnv().VNPAY_TMN_CODE) {
      console.warn(
        "[payments] VNPAY_TMN_CODE is not set: VNPay runs in MOCK mode. Customers pay VNPay orders on a test page and no money moves. Set VNPAY_TMN_CODE and VNPAY_HASH_SECRET before selling anything.",
      );
    }
  }
}
