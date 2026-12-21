import { notFound } from "next/navigation";

/**
 * 404 outside development. The /dev layout does this too, but a page renders
 * alongside its layout, so pages that read data call it themselves before
 * touching the database (otherwise `next build` would query at prerender).
 */
export function devOnly(): void {
  if (process.env.NODE_ENV === "production") notFound();
}
