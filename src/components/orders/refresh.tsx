"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Longest delay `setTimeout` can hold. */
const MAX_DELAY_MS = 2_147_483_647;

/** Reads the page again at a deadline, e.g. when the time to pay is over. */
export function RefreshAt({ at }: { at: number }) {
  const router = useRouter();
  useEffect(() => {
    // Half a second later, so the server agrees that the time has come.
    const delay = Math.max(0, at - Date.now()) + 500;
    if (delay > MAX_DELAY_MS) return;
    const timer = setTimeout(() => router.refresh(), delay);
    return () => clearTimeout(timer);
  }, [at, router]);
  return null;
}

const EVERY_MS = 4000;
const TIMES = 30;

/** Reads the page again every few seconds for two minutes. */
export function RefreshWhileWaiting() {
  const router = useRouter();
  useEffect(() => {
    let left = TIMES;
    const timer = setInterval(() => {
      router.refresh();
      left -= 1;
      if (left === 0) clearInterval(timer);
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
