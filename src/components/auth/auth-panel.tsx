import type { ReactNode } from "react";

/**
 * Two-column auth page: the form on the left, a short ruled fact sheet on
 * the right (stacked under the form on phones). Static: no request data.
 */
export function AuthPanel({
  eyebrow,
  title,
  description,
  aside,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-16 lg:px-6 lg:py-16">
      <section aria-labelledby="auth-title" className="flex flex-col gap-6">
        <header className="flex flex-col gap-3">
          <p className="eyebrow text-ink-2">{eyebrow}</p>
          <h1 id="auth-title" className="text-3xl leading-tight sm:text-4xl">
            {title}
          </h1>
          {description ? (
            <p className="text-base leading-7 text-ink-2">{description}</p>
          ) : null}
        </header>
        {children}
      </section>
      {aside ? (
        <aside className="border-t border-ink pt-6 lg:mt-24 lg:border-t-0 lg:border-l lg:border-rule lg:pt-0 lg:pl-10">
          {aside}
        </aside>
      ) : null}
    </div>
  );
}

/** Numbered datasheet-style list for the aside column. */
export function FactList({
  title,
  facts,
}: {
  title: string;
  facts: ReadonlyArray<string>;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="eyebrow text-ink-2">{title}</h2>
      <ol className="border-t border-rule text-sm">
        {facts.map((fact, index) => (
          <li
            key={fact}
            className="grid grid-cols-[2.5rem_1fr] gap-2 border-b border-rule py-3 leading-6"
          >
            <span className="font-mono text-xs leading-6 text-ink-2 tabular">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span>{fact}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
