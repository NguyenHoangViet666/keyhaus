"use client";

import type { ComponentProps } from "react";

import { cn } from "@/lib/cn";

import { controlBase } from "./control-styles";
import { useFieldControl } from "./field";

export type TextareaProps = ComponentProps<"textarea"> & {
  invalid?: boolean;
};

export function Textarea({
  className,
  invalid,
  id,
  required,
  rows = 4,
  ...props
}: TextareaProps) {
  const { controlProps } = useFieldControl({
    id,
    required,
    invalid,
    "aria-describedby": props["aria-describedby"],
    "aria-invalid": props["aria-invalid"],
  });
  return (
    <textarea
      rows={rows}
      className={cn(
        controlBase,
        "min-h-20 resize-y px-3 py-2 text-sm leading-6 pointer-coarse:text-base",
        className,
      )}
      {...props}
      {...controlProps}
    />
  );
}
