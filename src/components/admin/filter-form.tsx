"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTransition, type FormEvent, type ReactNode } from "react";

import { Button, buttonClasses } from "@/components/ui/button";

/**
 * Search and filters of an admin list. The state lives on the URL (PLAN 8.4):
 * empty fields are left out and the page number starts over. Works as a plain
 * GET form until React has loaded.
 */
export function FilterForm({
  pathname,
  active,
  children,
}: {
  pathname: string;
  /** Something is filtered: offers "Bỏ lọc". */
  active: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value.trim() !== "") {
        query.set(name, value.trim());
      }
    }
    const search = query.toString();
    startTransition(() =>
      router.push(search ? `${pathname}?${search}` : pathname),
    );
  };

  return (
    <form
      action={pathname}
      onSubmit={submit}
      role="search"
      aria-label="Lọc danh sách"
      className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap"
    >
      {children}
      <div className="flex gap-2">
        <Button type="submit" variant="secondary" loading={pending}>
          Lọc
        </Button>
        {active ? (
          <Link href={pathname} className={buttonClasses({ variant: "ghost" })}>
            Bỏ lọc
          </Link>
        ) : null}
      </div>
    </form>
  );
}
