/** Shared look of text-like controls (Input, Textarea, Select). */
export const controlBase =
  "w-full min-w-0 rounded-xs border border-rule-strong bg-paper text-ink transition-colors duration-150 placeholder:text-ink-2 not-disabled:hover:border-ink focus-visible:border-ink focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:bg-paper-2 disabled:text-ink-2 aria-invalid:border-danger aria-invalid:not-disabled:hover:border-danger";

export type ControlSize = "sm" | "md" | "lg";

/**
 * On touch screens the text is 16px: iOS zooms the page in when a field with
 * smaller text gets the focus.
 */
export const controlSizes: Record<ControlSize, string> = {
  sm: "h-8 px-2.5 text-sm pointer-coarse:h-10 pointer-coarse:text-base",
  md: "h-10 px-3 text-sm pointer-coarse:h-11 pointer-coarse:text-base",
  lg: "h-12 px-4 text-base",
};
