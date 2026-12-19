import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export type EmptyStateProps = {
  title: ReactNode;
  description?: ReactNode;
  /** The next step, e.g. a link to best sellers (PLAN Phase 9). */
  action?: ReactNode;
  /** Short mono label above the title, e.g. "Giỏ hàng · 0 sản phẩm". */
  eyebrow?: ReactNode;
  className?: string;
};

export function EmptyState({
  title,
  description,
  action,
  eyebrow,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 border border-dashed border-rule-strong px-6 py-12 text-center",
        className,
      )}
    >
      {eyebrow ? <p className="eyebrow text-ink-2">{eyebrow}</p> : null}
      <h2 className="max-w-md text-xl leading-7">{title}</h2>
      {description ? (
        <p className="max-w-md text-sm leading-6 text-ink-2">{description}</p>
      ) : null}
      {action ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>
      ) : null}
    </div>
  );
}
