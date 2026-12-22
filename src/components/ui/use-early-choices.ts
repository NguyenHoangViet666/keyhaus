"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Replays radio and checkbox choices made before React took over the page.
 *
 * React leaves such a choice in the DOM but never calls `onChange`: the box
 * looks ticked while the page ignores it, and a radio stays stuck because
 * clicking it again changes nothing. Right after hydration `defaultChecked`
 * holds what React rendered, so a difference is a choice React has not seen.
 */
export function useEarlyChoices(container: RefObject<HTMLElement | null>) {
  // Once per mount: Next.js runs effects again when the visitor comes back to
  // a page it kept, and by then a difference is a choice already handled.
  const done = useRef(false);

  useLayoutEffect(() => {
    if (done.current) return;
    const inputs =
      container.current?.querySelectorAll<HTMLInputElement>(
        'input[type="radio"], input[type="checkbox"]',
      ) ?? [];
    // Collected now, before React handles any click of its own.
    const missed = [...inputs].filter(
      (input) =>
        input.checked !== input.defaultChecked &&
        // The radio that lost its mark follows from the one that got it.
        (input.type === "checkbox" || input.checked),
    );
    // Replayed in a later task, where each click sees the previous one applied.
    const timer = setTimeout(() => {
      done.current = true;
      for (const input of missed) {
        // Another radio was picked in the meantime: the later choice wins.
        if (input.type === "radio" && !input.checked) continue;
        input.checked = input.defaultChecked;
        input.click();
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [container]);
}
