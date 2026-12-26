import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { buttonClasses } from "@/components/ui/button";

/** 40px icon link for the header (account, wishlist, cart). */
export function HeaderIconLink({
  href,
  label,
  count,
  onClick,
  className,
  children,
}: {
  href: string;
  label: string;
  /** Small counter badge, e.g. items in the cart. Hidden when 0/undefined. */
  count?: number;
  onClick?: ComponentProps<"a">["onClick"];
  className?: string;
  children: ReactNode;
}) {
  const showCount = count !== undefined && count > 0;
  return (
    <Link
      href={href}
      aria-label={showCount ? `${label}, ${count} sản phẩm` : label}
      title={label}
      onClick={onClick}
      className={buttonClasses({ variant: "ghost", size: "icon", className })}
    >
      {children}
      {showCount ? (
        <span
          // A new number is a new key cap: it drops into place.
          key={count}
          aria-hidden
          className="absolute top-0.5 right-0.5 inline-flex h-4 min-w-4 animate-mark-in items-center justify-center rounded-xs bg-signal px-1 font-mono text-[10px] leading-none font-semibold text-signal-ink tabular"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
