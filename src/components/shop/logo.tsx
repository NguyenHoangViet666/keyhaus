import Link from "next/link";

import { cn } from "@/lib/cn";

/** Text logo with an orange Esc keycap (PLAN 10.1). */
export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "group/key inline-flex h-10 items-center gap-2 rounded-xs text-xl font-bold tracking-tight text-ink",
        className,
      )}
    >
      <span
        aria-hidden
        className="keycap inline-flex w-8 items-start justify-start rounded-xs border border-ink bg-signal px-1 pt-0.5 font-mono text-[9px] leading-none font-semibold text-signal-ink lowercase [--key:1.75rem]"
      >
        esc
      </span>
      <span>KeyHaus</span>
    </Link>
  );
}
