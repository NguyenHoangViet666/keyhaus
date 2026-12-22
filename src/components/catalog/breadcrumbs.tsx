import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";

export type Crumb = { label: string; href?: string };

/** Path from the home page; the last item is the current page. */
export function Breadcrumbs({ items }: { items: ReadonlyArray<Crumb> }) {
  return (
    <nav aria-label="Đường dẫn">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-2">
        <li>
          <Link href="/" className="hover:text-ink hover:underline">
            Trang chủ
          </Link>
        </li>
        {items.map((item, index) => (
          <Fragment key={item.label}>
            <li aria-hidden>
              <ChevronRight className="size-3.5" />
            </li>
            <li>
              {item.href ? (
                <Link
                  href={item.href}
                  className="hover:text-ink hover:underline"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={index === items.length - 1 ? "page" : undefined}
                  className="aria-[current=page]:text-ink"
                >
                  {item.label}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
