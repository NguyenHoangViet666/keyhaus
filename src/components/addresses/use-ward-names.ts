"use client";

import { useEffect, useState } from "react";

const NONE: string[] = [];

/**
 * Ward names of a province for the suggestions under the field (PLAN 6.8).
 * Typing by hand always works, so a failed request just offers nothing.
 */
export function useWardNames(province: string, enabled: boolean): string[] {
  const [loaded, setLoaded] = useState<{ province: string; names: string[] }>();

  useEffect(() => {
    if (!enabled || province === "") return;
    const request = new AbortController();
    void (async () => {
      try {
        const response = await fetch(
          `/api/wards?province=${encodeURIComponent(province)}`,
          { signal: request.signal },
        );
        if (!response.ok) return;
        const { wards } = (await response.json()) as { wards: string[] };
        setLoaded({ province, names: wards });
      } catch {
        // Aborted or offline.
      }
    })();
    return () => request.abort();
  }, [province, enabled]);

  return loaded?.province === province ? loaded.names : NONE;
}
