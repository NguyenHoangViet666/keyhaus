import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getOutboxEmail } from "@/lib/data/dev-mailbox";
import { formatDateTimeVN } from "@/lib/domain/datetime";
import { getEnv } from "@/lib/env";
import { extractLinks } from "@/lib/mail/links";

import { devOnly } from "../../dev-only";
import { MailStatusBadge } from "../status-badge";

export const metadata: Metadata = {
  title: "Thư · Hộp thư dev",
  referrer: "no-referrer",
};

export default function DevMailPage({
  params,
}: PageProps<"/dev/mailbox/[id]">) {
  devOnly();
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 lg:px-6">
      <Link
        href="/dev/mailbox"
        className="self-start text-sm font-medium underline underline-offset-4 hover:no-underline"
      >
        Về hộp thư dev
      </Link>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Mail params={params} />
      </Suspense>
    </div>
  );
}

/** Links to this app become relative paths, so they work on any dev port. */
function localHref(url: string): string {
  const appOrigin = new URL(getEnv().APP_URL).origin;
  const parsed = new URL(url);
  return parsed.origin === appOrigin
    ? `${parsed.pathname}${parsed.search}`
    : url;
}

async function Mail({
  params,
}: {
  params: PageProps<"/dev/mailbox/[id]">["params"];
}) {
  devOnly();
  const { id } = await params;
  const email = /^\d+$/.test(id) ? await getOutboxEmail(Number(id)) : null;
  if (!email) notFound();
  const links = extractLinks(email.html);
  // Links open in a new tab; the frame runs no scripts and cannot navigate this page.
  const srcDoc = email.html.replace(/<head>/i, '<head><base target="_blank">');

  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 border-b border-ink pb-5">
        <p className="eyebrow text-ink-2">Thư #{email.id}</p>
        <h1 className="text-2xl leading-tight">{email.subject}</h1>
        <dl className="grid gap-x-6 gap-y-1 font-mono text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-ink-2">Gửi tới</dt>
          <dd>{email.to}</dd>
          <dt className="text-ink-2">Lúc</dt>
          <dd className="tabular">{formatDateTimeVN(email.createdAt)}</dd>
          <dt className="text-ink-2">Trạng thái</dt>
          <dd>
            <MailStatusBadge status={email.status} />
            {email.error ? (
              <span className="ml-2 text-danger-text">{email.error}</span>
            ) : null}
          </dd>
        </dl>
      </header>

      {links.length > 0 ? (
        <section aria-labelledby="mail-links" className="flex flex-col gap-2">
          <h2 id="mail-links" className="eyebrow text-ink-2">
            Liên kết trong thư
          </h2>
          <ul className="flex flex-col gap-1">
            {links.map((link) => (
              <li key={link}>
                <a
                  href={localHref(link)}
                  className="font-mono text-sm break-all underline underline-offset-4 hover:no-underline"
                >
                  {link}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="mail-html" className="flex flex-col gap-2">
        <h2 id="mail-html" className="eyebrow text-ink-2">
          Bản HTML
        </h2>
        <iframe
          title={`Nội dung thư: ${email.subject}`}
          srcDoc={srcDoc}
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          className="h-[32rem] w-full border border-rule bg-paper"
        />
      </section>

      <section aria-labelledby="mail-text" className="flex flex-col gap-2">
        <h2 id="mail-text" className="eyebrow text-ink-2">
          Bản chữ thuần
        </h2>
        <pre className="overflow-x-auto border border-rule bg-paper-2 p-4 font-mono text-xs leading-5 whitespace-pre-wrap">
          {email.text}
        </pre>
      </section>
    </article>
  );
}
