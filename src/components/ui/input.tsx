"use client";

import type { ComponentProps } from "react";

import { cn } from "@/lib/cn";

import { controlBase, controlSizes, type ControlSize } from "./control-styles";
import { useFieldControl } from "./field";

export type InputProps = Omit<ComponentProps<"input">, "size"> & {
  controlSize?: ControlSize;
  /** Marks the control invalid without a Field (Field sets this itself). */
  invalid?: boolean;
};

export function Input({
  className,
  controlSize = "md",
  invalid,
  id,
  required,
  type = "text",
  ...props
}: InputProps) {
  const { controlProps } = useFieldControl({
    id,
    required,
    invalid,
    "aria-describedby": props["aria-describedby"],
    "aria-invalid": props["aria-invalid"],
  });
  return (
    <input
      type={type}
      className={cn(controlBase, controlSizes[controlSize], className)}
      {...props}
      {...controlProps}
    />
  );
}
