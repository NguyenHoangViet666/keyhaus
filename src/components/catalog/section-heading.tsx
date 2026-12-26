import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** Title row of a page section, with an optional "see all" link. */
export function SectionHeading({
  id,
  title,
  aside,
  href,
  linkLabel,
}: {
  id?: string;
  title: ReactNode;
  /** Extra information next to the title, e.g. a countdown. */
  aside?: ReactNode;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <h2 id={id} className="text-2xl leading-8 sm:text-3xl sm:leading-9">
          {title}
        </h2>
        {aside}
      </div>
      {href && linkLabel ? (
        <Link
          href={href}
          className="group inline-flex min-h-6 items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline"
        >
          {linkLabel}
          <ArrowRight
            aria-hidden
            className="size-4 transition-transform duration-200 group-hover:translate-x-1"
          />
        </Link>
      ) : null}
    </div>
  );
}
