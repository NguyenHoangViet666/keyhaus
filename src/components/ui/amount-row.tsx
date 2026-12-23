import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/** "Tạm tính ...... 500.000₫" inside a <dl>. */
export function AmountRow({
  label,
  plain = false,
  children,
}: {
  label: ReactNode;
  /** Words instead of a number. */
  plain?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-ink-2">{label}</dt>
      <dd className={cn("text-right", !plain && "font-mono tabular")}>
        {children}
      </dd>
    </div>
  );
}

/** Last row of the list, under a rule. */
export function TotalRow({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-rule pt-4">
      <dt className="font-semibold">{label}</dt>
      <dd className="font-mono text-xl font-semibold tabular">{children}</dd>
    </div>
  );
}
