"use client";

import { Search } from "lucide-react";
import Form from "next/form";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import { ProductCardPrice } from "@/components/catalog/card-price";
import { Highlight } from "@/components/catalog/highlight";
import { cn } from "@/lib/cn";
import type { SuggestionsDTO } from "@/lib/data/catalog-types";

import { categoryHref, productHref } from "./nav-data";

const MIN_LENGTH = 2;
const DEBOUNCE_MS = 200;

type Suggestions = SuggestionsDTO & { q: string };

/**
 * Search box: a plain GET form to /search?q= that also suggests products and
 * categories while typing (PLAN 6.12, combobox pattern of the ARIA APG).
 */
export function SearchForm({
  id,
  label,
  className,
}: {
  /** Unique id: the header and the 404 page can both show a search box. */
  id: string;
  /** Name of the search landmark; must differ when a page has two. */
  label: string;
  className?: string;
}) {
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const followedUrl = useRef(false);
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Suggestions | null>(null);
  const [active, setActive] = useState(-1);

  const q = value.replace(/\s+/g, " ").trim();

  const followUrl = useCallback((words: string) => {
    // Text typed before the page was interactive wins over the URL.
    const typed = followedUrl.current ? "" : (inputRef.current?.value ?? "");
    followedUrl.current = true;
    setValue(typed || words);
  }, []);

  useEffect(() => {
    if (!open || q.length < MIN_LENGTH) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/search/suggest?q=${encodeURIComponent(q)}`,
          { signal: controller.signal },
        );
        if (!response.ok) return;
        const data = (await response.json()) as SuggestionsDTO;
        setFound({ ...data, q });
        setActive(-1);
      } catch {
        // Aborted by the next key press, or offline: the form still works.
      }
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [q, open]);

  // Older suggestions stay up while the next ones load, so the list does not
  // blink; they go away once the text is too short to search.
  const shown = q.length >= MIN_LENGTH ? found : null;
  const options = shown
    ? [
        ...shown.categories.map((category) => ({
          href: categoryHref(category.slug),
          category,
        })),
        ...shown.products.map((product) => ({
          href: productHref(product.slug),
          product,
        })),
      ]
    : [];
  const expanded = open && options.length > 0;
  const optionId = (index: number) => `${listId}-${index}`;

  const close = () => {
    setOpen(false);
    setActive(-1);
  };

  const go = (href: string) => {
    close();
    router.push(href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter and arrows belong to the input method while it composes a word
    // (Vietnamese Telex/VNI keyboards).
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (options.length === 0) return;
      event.preventDefault();
      if (!expanded) {
        setOpen(true);
        return;
      }
      // -1 is the text itself, so the arrows go around through it.
      const step = event.key === "ArrowDown" ? 1 : -1;
      const count = options.length + 1;
      setActive((current) => ((current + 1 + step + count) % count) - 1);
    } else if (event.key === "Enter" && expanded && active >= 0) {
      const option = options[active];
      if (!option) return;
      event.preventDefault();
      go(option.href);
    }
  };

  return (
    <div
      className={cn("relative w-full", className)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <Suspense fallback={null}>
        <FollowUrl onChange={followUrl} />
      </Suspense>
      <Form
        action="/search"
        role="search"
        aria-label={label}
        className="flex w-full"
        onSubmit={close}
      >
        <label htmlFor={id} className="sr-only">
          Tìm sản phẩm
        </label>
        <input
          ref={inputRef}
          id={id}
          name="q"
          type="search"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            expanded && active >= 0 ? optionId(active) : undefined
          }
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Tìm bàn phím, switch, keycap…"
          maxLength={60}
          autoComplete="off"
          enterKeyHint="search"
          className="h-10 w-full min-w-0 flex-1 rounded-l-xs border border-r-0 border-rule-strong bg-paper px-3 text-sm text-ink transition-colors duration-150 placeholder:text-ink-2 hover:border-ink focus-visible:border-ink focus-visible:outline-offset-0 pointer-coarse:h-11 pointer-coarse:text-base"
        />
        <button
          type="submit"
          aria-label="Tìm"
          className="inline-flex h-10 w-11 shrink-0 items-center justify-center rounded-r-xs border border-ink bg-ink text-paper transition-colors duration-150 hover:border-signal hover:bg-signal hover:text-signal-ink pointer-coarse:h-11"
        >
          <Search aria-hidden className="size-4" />
        </button>
      </Form>

      <div
        id={listId}
        role="listbox"
        aria-label="Gợi ý tìm kiếm"
        hidden={!expanded}
        className="absolute inset-x-0 top-full z-40 mt-1 max-h-[70dvh] overflow-y-auto border border-ink bg-paper"
        // Keep the focus in the text box: a click must not close the list first.
        onMouseDown={(event) => event.preventDefault()}
      >
        {expanded
          ? options.map((option, index) => (
              <div
                key={option.href}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                ref={
                  index === active
                    ? (node) => node?.scrollIntoView({ block: "nearest" })
                    : undefined
                }
                onClick={() => go(option.href)}
                onMouseMove={() => setActive(index)}
                className={cn(
                  "flex cursor-pointer items-center gap-3 border-b border-rule px-3 py-2 text-sm last:border-b-0",
                  index === active && "bg-paper-2",
                )}
              >
                {"category" in option ? (
                  <>
                    <span className="eyebrow text-ink-2">Danh mục</span>
                    <span className="font-medium">
                      <Highlight text={option.category.name} query={q} />
                    </span>
                  </>
                ) : (
                  <>
                    <span className="relative aspect-[4/3] w-14 shrink-0 border border-rule bg-photo">
                      {option.product.image ? (
                        <Image
                          src={option.product.image.url}
                          alt=""
                          fill
                          sizes="56px"
                          className="object-contain"
                        />
                      ) : null}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">
                        <Highlight text={option.product.name} query={q} />
                      </span>
                      <ProductCardPrice
                        price={option.product.price}
                        flash={option.product.flash}
                        asOf={shown?.asOf ?? 0}
                        size="sm"
                      />
                    </span>
                  </>
                )}
              </div>
            ))
          : null}
      </div>
      <p aria-live="polite" className="sr-only">
        {expanded
          ? `${options.length} gợi ý, dùng phím mũi tên để chọn.`
          : null}
      </p>
    </div>
  );
}

/** Shows the searched words on /search and clears the box elsewhere. */
function FollowUrl({ onChange }: { onChange: (value: string) => void }) {
  const pathname = usePathname();
  const q = useSearchParams().get("q") ?? "";
  const current = pathname === "/search" ? q.slice(0, 60) : "";
  useEffect(() => {
    onChange(current);
  }, [current, pathname, onChange]);
  return null;
}
