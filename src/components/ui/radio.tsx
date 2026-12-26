import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

export type RadioProps = Omit<ComponentProps<"input">, "type"> & {
  label: ReactNode;
  description?: ReactNode;
};

/** Native radio; group several with the same `name` inside a <Fieldset>. */
export function Radio({
  label,
  description,
  className,
  disabled,
  ...props
}: RadioProps) {
  return (
    <label
      className={cn(
        "group inline-flex min-h-6 cursor-pointer items-start gap-2.5 text-sm leading-5 text-ink",
        disabled && "cursor-not-allowed text-ink-2",
        className,
      )}
    >
      <span className="relative mt-0.5 inline-flex size-4 shrink-0">
        <input
          type="radio"
          disabled={disabled}
          className="peer size-4 cursor-[inherit] appearance-none rounded-full border border-rule-strong bg-paper transition-colors duration-150 group-hover:border-ink checked:border-ink disabled:bg-paper-2"
          {...props}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 m-auto hidden size-2 animate-mark-in rounded-full bg-ink peer-checked:block"
        />
      </span>
      <span className="flex flex-col">
        <span>{label}</span>
        {description ? (
          <span className="text-xs text-ink-2">{description}</span>
        ) : null}
      </span>
    </label>
  );
}
