"use client";

import { useTheme } from "next-themes";
import { flushSync } from "react-dom";

import { motionAllowed } from "@/components/motion/motion";

/**
 * `setTheme` that pulls the new colours down over the page (`theme` view
 * transition in globals.css). Changes at once where that is not possible.
 */
export function useThemeChange(): (theme: string) => void {
  const { setTheme } = useTheme();
  return (theme) => {
    if (!("startViewTransition" in document) || !motionAllowed()) {
      setTheme(theme);
      return;
    }
    // next-themes sets the class in an effect; flushing runs it in time.
    const update = () => flushSync(() => setTheme(theme));
    try {
      document.startViewTransition({ update, types: ["theme"] });
    } catch {
      // Older browsers take only a function, and have no types.
      document.startViewTransition(update);
    }
  };
}
