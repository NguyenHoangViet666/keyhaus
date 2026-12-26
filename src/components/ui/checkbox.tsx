import { Check } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

export type CheckboxProps = Omit<ComponentProps<"input">, "type"> & {
  label: ReactNode;
  /** Small text under the label, e.g. a count or an explanation. */
  description?: ReactNode;
};

/**
 * Native checkbox drawn as a 2px-radius square. The whole row is the label,
 * so the click target is larger than the box.
 */
export function Checkbox({
  label,
  description,
  className,
  disabled,
  ...props
}: CheckboxProps) {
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
          type="checkbox"
          disabled={disabled}
          className="peer size-4 cursor-[inherit] appearance-none rounded-xs border border-rule-strong bg-paper transition-colors duration-150 group-hover:border-ink checked:border-ink checked:bg-ink disabled:bg-paper-2 aria-invalid:border-danger"
          {...props}
        />
        <Check
          aria-hidden
          strokeWidth={3}
          className="pointer-events-none absolute inset-0 m-auto hidden size-3 animate-mark-in text-paper peer-checked:block"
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
