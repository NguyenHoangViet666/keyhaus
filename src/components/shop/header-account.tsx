import { User } from "lucide-react";
import Link from "next/link";

import { buttonClasses } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/dal";

const accountButton = buttonClasses({
  variant: "ghost",
  size: "md",
  className: "w-10 px-0 pointer-coarse:max-lg:w-11 lg:w-auto lg:px-3",
});

/**
 * Static stand-in while the session is read; part of the prerendered shell.
 * Same footprint as the final link so the header does not jump.
 */
export function HeaderAccountFallback() {
  return (
    <Link
      href="/account"
      aria-label="Tài khoản"
      title="Tài khoản"
      className={accountButton}
    >
      <User aria-hidden />
      <Skeleton className="hidden h-3 w-16 lg:block" />
    </Link>
  );
}

/** Last word of a Vietnamese full name is the given name: "Nguyễn Văn An" -> "An". */
function givenName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1] ?? fullName;
}

/**
 * Signed-in state in the header (PLAN 9, Phase 3). Reads the session, so it
 * renders inside <Suspense> and the rest of the header stays prerendered.
 */
export async function HeaderAccount() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link href="/login" title="Đăng nhập" className={accountButton}>
        <User aria-hidden />
        <span className="sr-only lg:not-sr-only">Đăng nhập</span>
      </Link>
    );
  }

  const name = givenName(user.fullName);
  return (
    <Link
      href="/account"
      title={`Tài khoản của ${user.fullName}`}
      aria-label={`Tài khoản của ${user.fullName}`}
      className={accountButton}
    >
      {/* A drawing, not text: the name next to it is what people can say. */}
      <span
        aria-hidden
        data-initial={name.charAt(0)}
        className="inline-flex size-6 items-center justify-center rounded-xs border border-ink bg-ink font-mono text-[11px] font-semibold text-paper uppercase before:content-[attr(data-initial)]"
      />
      <span aria-hidden className="hidden max-w-[9rem] truncate lg:inline">
        {name}
      </span>
    </Link>
  );
}
