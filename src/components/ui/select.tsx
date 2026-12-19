"use client";

import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";

import { cn } from "@/lib/cn";

import { controlBase, controlSizes, type ControlSize } from "./control-styles";
import { useFieldControl } from "./field";

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = Omit<ComponentProps<"select">, "size"> & {
  controlSize?: ControlSize;
  invalid?: boolean;
  /** Rendered as <option>s; children work too (e.g. <optgroup>). */
  options?: ReadonlyArray<SelectOption>;
  /** First, empty option such as "Chọn tỉnh/thành". */
  placeholder?: string;
};

/** Native <select>: keyboard, mobile pickers and screen readers for free. */
export function Select({
  className,
  controlSize = "md",
  invalid,
  id,
  required,
  options,
  placeholder,
  children,
  ...props
}: SelectProps) {
  const { controlProps } = useFieldControl({
    id,
    required,
    invalid,
    "aria-describedby": props["aria-describedby"],
    "aria-invalid": props["aria-invalid"],
  });
  return (
    <div className={cn("relative w-full", className)}>
      <select
        className={cn(
          controlBase,
          controlSizes[controlSize],
          "cursor-pointer appearance-none pr-9",
        )}
        {...props}
        {...controlProps}
      >
        {placeholder !== undefined ? (
          <option value="" disabled={required}>
            {placeholder}
          </option>
        ) : null}
        {options?.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-2"
      />
    </div>
  );
}
