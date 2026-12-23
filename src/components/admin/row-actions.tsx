import type { ReactNode } from "react";

/** Buttons at the end of a table row. */
export function RowActions({ children }: { children: ReactNode }) {
  return <div className="flex justify-end gap-2">{children}</div>;
}
