"use client";

import { useCallback, useSyncExternalStore } from "react";

import { salePhase, type SalePhase } from "@/lib/domain/pricing";

/** Longest delay `setTimeout` can hold (about 24 days). */
const MAX_DELAY = 2_147_000_000;

/**
 * Phase of a flash sale by the visitor's clock. Pages are cached, so the
 * HTML uses the phase at `asOf` (when the data was read); after hydration
 * this corrects itself and flips on time, without polling.
 */
export function useSalePhase(
  startsAt: number,
  endsAt: number,
  asOf: number,
): SalePhase {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const timers = [startsAt, endsAt]
        .map((time) => time - Date.now())
        .filter((delay) => delay > 0 && delay < MAX_DELAY)
        .map((delay) => window.setTimeout(onChange, delay + 20));
      // Timers sleep with the tab: look again when it comes back.
      document.addEventListener("visibilitychange", onChange);
      return () => {
        timers.forEach((timer) => window.clearTimeout(timer));
        document.removeEventListener("visibilitychange", onChange);
      };
    },
    [startsAt, endsAt],
  );
  return useSyncExternalStore(
    subscribe,
    () => salePhase({ startsAt, endsAt }, Date.now()),
    () => salePhase({ startsAt, endsAt }, asOf),
  );
}
