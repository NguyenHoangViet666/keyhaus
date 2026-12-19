import { Search } from "lucide-react";
import Form from "next/form";

import { cn } from "@/lib/cn";

/**
 * Plain GET form to /search?q= (next/form prefetches the results page).
 * TODO(phase-4): autocomplete from /api/search/suggest.
 */
export function SearchForm({
  id,
  label,
  className,
  defaultValue,
}: {
  /** Unique id: the header and the 404 page can both show a search box. */
  id: string;
  /** Name of the search landmark; must differ when a page has two. */
  label: string;
  className?: string;
  defaultValue?: string;
}) {
  return (
    <Form
      action="/search"
      role="search"
      aria-label={label}
      className={cn("flex w-full", className)}
    >
      <label htmlFor={id} className="sr-only">
        Tìm sản phẩm
      </label>
      <input
        id={id}
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder="Tìm bàn phím, switch, keycap…"
        maxLength={60}
        autoComplete="off"
        enterKeyHint="search"
        className="h-10 w-full min-w-0 flex-1 rounded-l-xs border border-r-0 border-rule-strong bg-paper px-3 text-sm text-ink transition-colors duration-150 placeholder:text-ink-2 hover:border-ink focus-visible:border-ink focus-visible:outline-offset-0"
      />
      <button
        type="submit"
        aria-label="Tìm"
        className="inline-flex h-10 w-11 shrink-0 items-center justify-center rounded-r-xs border border-ink bg-ink text-paper transition-colors duration-150 hover:border-signal hover:bg-signal hover:text-signal-ink"
      >
        <Search aria-hidden className="size-4" />
      </button>
    </Form>
  );
}
