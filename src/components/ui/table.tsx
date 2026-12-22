import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * Datasheet table: 1px rules, alternating `--paper-2` rows, mono numbers.
 * Scrolls sideways inside its own box on narrow screens; the box takes
 * keyboard focus so arrow keys can scroll it, and is named by `label`
 * (or a string caption).
 */
export function Table({
  className,
  caption,
  label,
  children,
  ...props
}: ComponentProps<"table"> & {
  caption?: ReactNode;
  /** Name of the scroll region, e.g. "Danh sách đơn hàng". */
  label?: string;
}) {
  const regionLabel =
    label ?? (typeof caption === "string" ? caption : undefined);
  return (
    <div
      role={regionLabel ? "region" : undefined}
      aria-label={regionLabel}
      tabIndex={0}
      className="relative w-full overflow-x-auto border border-rule focus-visible:outline-offset-0"
    >
      <table
        className={cn("w-full border-collapse text-left text-sm", className)}
        {...props}
      >
        {caption ? (
          <caption className="border-b border-rule px-3 py-2 text-left eyebrow text-ink-2">
            {caption}
          </caption>
        ) : null}
        {children}
      </table>
    </div>
  );
}

export function TableHead({ className, ...props }: ComponentProps<"thead">) {
  return (
    <thead
      className={cn("border-b border-ink bg-paper", className)}
      {...props}
    />
  );
}

export function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return (
    <tbody
      className={cn("[&>tr:nth-child(even)]:bg-paper-2", className)}
      {...props}
    />
  );
}

export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      className={cn("border-b border-rule last:border-b-0", className)}
      {...props}
    />
  );
}

export function TableHeaderCell({
  className,
  numeric = false,
  scope = "col",
  ...props
}: ComponentProps<"th"> & { numeric?: boolean }) {
  return (
    <th
      scope={scope}
      className={cn(
        "h-10 px-3 align-middle eyebrow font-medium whitespace-nowrap text-ink-2",
        numeric && "text-right",
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({
  className,
  numeric = false,
  ...props
}: ComponentProps<"td"> & { numeric?: boolean }) {
  return (
    <td
      className={cn(
        "px-3 py-2.5 align-middle",
        numeric && "text-right font-mono tabular",
        className,
      )}
      {...props}
    />
  );
}
