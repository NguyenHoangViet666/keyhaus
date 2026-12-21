import type { ReactNode } from "react";

/** Title block of an /account page. Static, part of the shell. */
export function AccountHeading({
  title,
  description,
}: {
  title: string;
  description?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-2 border-b border-ink pb-5">
      <p className="eyebrow text-ink-2">Tài khoản</p>
      <h1 className="text-3xl leading-tight">{title}</h1>
      {description ? (
        <p className="max-w-2xl text-sm leading-6 text-ink-2">{description}</p>
      ) : null}
    </header>
  );
}
