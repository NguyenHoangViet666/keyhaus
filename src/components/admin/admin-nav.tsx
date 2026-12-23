"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";

import { LogoutButton } from "@/components/account/logout-button";
import { buttonClasses } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { cn } from "@/lib/cn";

import { isCurrentItem, type AdminNavGroup } from "./nav-items";

type Props = { groups: ReadonlyArray<AdminNavGroup> };

/** Left column on wide screens. */
export function AdminSidebar({ groups }: Props) {
  return (
    <nav
      aria-label="Mục quản trị"
      className="hidden w-56 shrink-0 border-r border-rule lg:block"
    >
      <div className="sticky top-0 max-h-dvh overflow-y-auto py-6">
        <Suspense fallback={<NavList groups={groups} pathname="" />}>
          <CurrentNavList groups={groups} />
        </Suspense>
      </div>
    </nav>
  );
}

/** The same list behind a button on phones and tablets. */
export function AdminMenuButton({ groups }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Mở menu quản trị"
        className={buttonClasses({
          variant: "ghost",
          size: "icon",
          className: "-ml-2 text-paper hover:text-ink lg:hidden",
        })}
      >
        <Menu aria-hidden />
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Quản trị"
        side="left"
        footer={
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-6 items-center text-sm font-medium underline-offset-4 hover:underline pointer-coarse:min-h-10"
            >
              Về cửa hàng
            </Link>
            <LogoutButton />
          </div>
        }
      >
        <nav aria-label="Mục quản trị" className="py-4">
          <CurrentNavList groups={groups} onNavigate={() => setOpen(false)} />
        </nav>
      </Drawer>
    </>
  );
}

function CurrentNavList(props: Props & { onNavigate?: () => void }) {
  return <NavList {...props} pathname={usePathname()} />;
}

function NavList({
  groups,
  pathname,
  onNavigate,
}: Props & { pathname: string; onNavigate?: () => void }) {
  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="px-5 pb-1 eyebrow text-ink-2">{group.label}</p>
          <ul>
            {group.items.map((item) => {
              const current = isCurrentItem(item.href, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex h-9 items-center border-l-2 px-[18px] text-sm transition-colors duration-150 hover:bg-paper-2 focus-visible:-outline-offset-2 max-lg:h-11",
                      current
                        ? "border-ink bg-paper-2 font-semibold text-ink"
                        : "border-transparent text-ink-2 hover:text-ink",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
