"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";

import { useThemeChange } from "./use-theme-change";

/**
 * Header icon button. Both icons are rendered and CSS picks one from the
 * `dark` class, so the server HTML matches whatever theme the client has.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme } = useTheme();
  const changeTheme = useThemeChange();
  return (
    <button
      type="button"
      onClick={() => changeTheme(resolvedTheme === "dark" ? "light" : "dark")}
      aria-label="Đổi giao diện sáng/tối"
      title="Đổi giao diện sáng/tối"
      className={buttonClasses({ variant: "ghost", size: "icon", className })}
    >
      <Moon aria-hidden className="dark:hidden" />
      <Sun aria-hidden className={cn("hidden dark:block")} />
    </button>
  );
}
