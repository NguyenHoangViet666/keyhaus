import type { ComponentProps } from "react";

import { cn } from "@/lib/cn";

/**
 * Placeholder block shaped like the content it stands for. Hidden from
 * screen readers: mark the loading region with aria-busy instead.
 */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn(
        "animate-pulse bg-paper-2 motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}
