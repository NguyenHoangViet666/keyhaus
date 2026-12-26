"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useId } from "react";

import { cn } from "@/lib/cn";

import { useHydrated } from "./use-hydrated";
import { useThemeChange } from "./use-theme-change";

const OPTIONS = [
  { value: "light", label: "Sáng", icon: Sun },
  { value: "dark", label: "Tối", icon: Moon },
  { value: "system", label: "Theo máy", icon: Monitor },
] as const;

/**
 * Three-way theme choice (footer, /dev/ui). Native radios: arrow keys move
 * between options. Nothing is checked until hydration, because the server
 * cannot know the stored choice.
 */
export function ThemeSwitcher({ className }: { className?: string }) {
  const { theme } = useTheme();
  const changeTheme = useThemeChange();
  const hydrated = useHydrated();
  const name = useId();

  return (
    <fieldset className={cn("flex flex-wrap items-center gap-2", className)}>
      <legend className="sr-only">Giao diện</legend>
      <span aria-hidden className="eyebrow whitespace-nowrap text-ink-2">
        Giao diện
      </span>
      <div className="flex rounded-xs border border-rule-strong">
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <label
            key={value}
            className="relative inline-flex h-8 cursor-pointer items-center gap-1.5 border-r border-rule px-2.5 text-xs whitespace-nowrap text-ink-2 last:border-r-0 has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink pointer-coarse:h-10"
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={hydrated ? theme === value : false}
              onChange={() => changeTheme(value)}
              className="sr-only"
            />
            <Icon aria-hidden className="size-3.5" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
