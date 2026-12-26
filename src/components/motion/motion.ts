/** Shared by everything that is animated from JavaScript. */

/** `--ease-travel` of globals.css. */
export const EASE_TRAVEL = "cubic-bezier(0.3, 0, 0.1, 1)";

/** Whether to animate at all. CSS animations are switched off in globals.css. */
export const motionAllowed = (): boolean =>
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
