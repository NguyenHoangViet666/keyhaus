"use client";

import { RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { KeycapRow } from "@/components/shop/keycap-row";
import { Button, buttonClasses } from "@/components/ui/button";

/** `error.digest` from a Server Component error, to quote to support. */
export function errorDigest(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "digest" in error) {
    const digest = (error as { digest?: unknown }).digest;
    if (typeof digest === "string" && digest !== "") return digest;
  }
  return undefined;
}

/**
 * Shared body of error.tsx and global-error.tsx. Never shows the message or
 * stack (PLAN 13): only a generic text and the digest that matches the
 * server log.
 */
export function ErrorView({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = errorDigest(error);

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 lg:grid-cols-[auto_1fr] lg:gap-16 lg:px-6 lg:py-20">
      <KeycapRow text="500" accentIndex={0} />
      <div className="flex max-w-xl flex-col gap-4">
        <p className="eyebrow text-ink-2">Lỗi 500 · Máy chủ</p>
        <h1 className="text-3xl leading-tight sm:text-4xl">
          Trang này đang gặp sự cố
        </h1>
        <p className="text-base leading-7 text-ink-2">
          Máy chủ gặp lỗi khi tải trang. Bấm thử lại; nếu vẫn lỗi, gửi mã bên
          dưới cho KeyHaus để được kiểm tra.
        </p>
        {digest ? (
          <dl className="grid max-w-md grid-cols-[auto_1fr] border border-rule text-sm">
            <dt className="flex items-center border-r border-rule bg-paper-2 px-3 py-2 eyebrow text-ink-2">
              Mã lỗi
            </dt>
            <dd className="px-3 py-2 font-mono break-all select-all">
              {digest}
            </dd>
          </dl>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-2">
          <Button onClick={retry} leadingIcon={<RotateCw aria-hidden />}>
            Thử lại
          </Button>
          <Link href="/" className={buttonClasses({ variant: "secondary" })}>
            Về trang chủ
          </Link>
        </div>
      </div>
    </section>
  );
}
