import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

export type AdminCrumb = { label: string; href: string };

/** Breadcrumb, title and main action of an admin page. */
export function AdminHeading({
  crumbs = [],
  title,
  description,
  actions,
}: {
  /** Pages between "Quản trị" and this one. */
  crumbs?: ReadonlyArray<AdminCrumb>;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 border-b border-ink pb-5">
      <nav aria-label="Đường dẫn">
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-2">
          {[{ label: "Quản trị", href: "/admin" }, ...crumbs].map((crumb) => (
            <Fragment key={crumb.href}>
              <li>
                <Link
                  href={crumb.href}
                  className="inline-flex min-h-6 items-center hover:text-ink hover:underline pointer-coarse:min-h-10"
                >
                  {crumb.label}
                </Link>
              </li>
              <li aria-hidden>
                <ChevronRight className="size-3.5" />
              </li>
            </Fragment>
          ))}
          <li aria-current="page" className="text-ink">
            {title}
          </li>
        </ol>
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl leading-tight break-words">{title}</h1>
          {description ? (
            <div className="max-w-2xl text-sm leading-6 text-ink-2">
              {description}
            </div>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

/** Column of blocks every admin page is made of. */
export function AdminPage({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-6">{children}</div>;
}

/** Ruled box with a small title, for detail pages and the dashboard. */
export function AdminPanel({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col border border-rule">
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-rule px-4 py-2">
        <h2 className="text-sm leading-5 font-semibold">{title}</h2>
        {aside}
      </header>
      <div className="min-w-0 p-4">{children}</div>
    </section>
  );
}
