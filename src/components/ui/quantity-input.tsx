"use client";

import { Minus, Plus } from "lucide-react";
import { useState, type ChangeEvent } from "react";

import { cn } from "@/lib/cn";
import { clampQuantity, parseQuantity } from "@/lib/ui/quantity";

export type QuantityInputProps = {
  /** Form field name; the input submits its value with the form. */
  name?: string;
  /** Controlled value; pair with onChange. */
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  min?: number;
  /** Upper bound from the caller: min(10, stock) for a cart line (PLAN 5.4). */
  max?: number;
  disabled?: boolean;
  /** Accessible name, e.g. "Số lượng Gateron Yellow / Trắng". */
  label?: string;
  id?: string;
  size?: "sm" | "md";
  className?: string;
};

/** − [ 2 ] + stepper. Typing is allowed; the value is clamped on blur. */
export function QuantityInput({
  name,
  value,
  defaultValue = 1,
  onChange,
  min = 1,
  max = 10,
  disabled = false,
  label = "Số lượng",
  id,
  size = "md",
  className,
}: QuantityInputProps) {
  const [inner, setInner] = useState(() =>
    clampQuantity(defaultValue, min, max),
  );
  const current = clampQuantity(value ?? inner, min, max);
  const [draft, setDraft] = useState<string | null>(null);

  const commit = (next: number) => {
    const clamped = clampQuantity(next, min, max);
    setDraft(null);
    if (value === undefined) setInner(clamped);
    if (clamped !== current) onChange?.(clamped);
  };

  const onInput = (event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.target.value.replace(/[^\d]/g, "").slice(0, 4));
  };

  const box =
    size === "sm" ? "h-8 pointer-coarse:h-10" : "h-10 pointer-coarse:h-11";
  const button = cn(
    "inline-flex w-9 shrink-0 items-center justify-center text-ink transition-colors duration-150 not-disabled:hover:bg-paper-2 focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:text-ink-2 disabled:opacity-50 pointer-coarse:w-11",
  );

  return (
    <div
      className={cn(
        "inline-flex items-stretch rounded-xs border border-rule-strong bg-paper",
        box,
        disabled && "opacity-60",
        className,
      )}
    >
      <button
        type="button"
        className={cn(button, "border-r border-rule")}
        onClick={() => commit(current - 1)}
        disabled={disabled || current <= min}
        aria-label={`Giảm ${label.toLowerCase()}`}
      >
        <Minus aria-hidden className="size-4" />
      </button>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        role="spinbutton"
        aria-label={label}
        aria-valuenow={current}
        aria-valuemin={min}
        aria-valuemax={max}
        value={draft ?? String(current)}
        onChange={onInput}
        onBlur={() => commit(parseQuantity(draft ?? "", current, min, max))}
        onKeyDown={(event) => {
          if (event.key === "Enter" && draft !== null) {
            commit(parseQuantity(draft, current, min, max));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            commit(current + 1);
          } else if (event.key === "ArrowDown") {
            event.preventDefault();
            commit(current - 1);
          }
        }}
        disabled={disabled}
        className="w-11 min-w-0 bg-transparent text-center font-mono text-sm text-ink tabular focus-visible:-outline-offset-2 disabled:cursor-not-allowed pointer-coarse:text-base"
      />
      <button
        type="button"
        className={cn(button, "border-l border-rule")}
        onClick={() => commit(current + 1)}
        disabled={disabled || current >= max}
        aria-label={`Tăng ${label.toLowerCase()}`}
      >
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}
