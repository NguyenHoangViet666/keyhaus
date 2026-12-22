"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

import { parseStoredIds } from "@/lib/ui/stored-list";

/**
 * A list of product ids in `localStorage`, shared by every component on the
 * page and by other tabs. During SSR and hydration the list is empty.
 */

/** Components in this tab: the `storage` event only reaches other tabs. */
const listeners = new Set<() => void>();

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Storage blocked (private mode, policy): behave like an empty list.
    return null;
  }
}

export function writeStoredIds(key: string, ids: ReadonlyArray<number>): void {
  try {
    if (ids.length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

/** Current ids, outside of React rendering (event handlers, effects). */
export function readStoredIds(key: string, max: number): number[] {
  return parseStoredIds(read(key), max);
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useStoredIds(key: string, max: number): number[] {
  const raw = useSyncExternalStore(
    subscribe,
    useCallback(() => read(key), [key]),
    () => null,
  );
  return useMemo(() => parseStoredIds(raw, max), [raw, max]);
}
