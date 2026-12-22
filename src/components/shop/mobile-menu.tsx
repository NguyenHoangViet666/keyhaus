"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { buttonClasses } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";

import {
  ACCOUNT_LINKS,
  categoryHref,
  shortCategoryName,
  type NavCategories,
} from "./nav-data";

const linkClass =
  "flex min-h-11 items-center px-5 text-sm font-medium text-ink hover:bg-paper-2";

/** Hamburger + left drawer with categories and account links (< lg). */
export function MobileMenu({ categories }: { categories: NavCategories }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Mở menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={buttonClasses({
          variant: "ghost",
          size: "icon",
          className: "-ml-2 lg:hidden",
        })}
      >
        <Menu aria-hidden />
      </button>
      <Drawer
        open={open}
        onClose={close}
        side="left"
        title="Menu"
        footer={<ThemeSwitcher />}
      >
        <nav aria-label="Danh mục sản phẩm" className="py-2">
          <p className="px-5 pt-3 pb-2 eyebrow text-ink-2">Danh mục</p>
          <ul>
            {categories.map((category) => (
              <li key={category.slug} className="border-b border-rule">
                <Link
                  href={categoryHref(category.slug)}
                  onClick={close}
                  className={linkClass}
                >
                  {category.name}
                </Link>
                {category.children.length > 0 ? (
                  <ul className="pb-2">
                    {category.children.map((child) => (
                      <li key={child.slug}>
                        <Link
                          href={categoryHref(child.slug)}
                          onClick={close}
                          className="flex min-h-10 items-center pr-5 pl-9 text-sm text-ink-2 hover:bg-paper-2 hover:text-ink"
                        >
                          {shortCategoryName(child.name, category.name)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
            <li className="border-b border-rule">
              <Link href="/flash-sale" onClick={close} className={linkClass}>
                <span
                  aria-hidden
                  className="mr-2 inline-block size-2 rounded-xs bg-signal"
                />
                Flash sale
              </Link>
            </li>
          </ul>
        </nav>
        <nav aria-label="Tài khoản" className="py-2">
          <p className="px-5 pt-3 pb-2 eyebrow text-ink-2">Tài khoản</p>
          <ul>
            {ACCOUNT_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} onClick={close} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Drawer>
    </>
  );
}
