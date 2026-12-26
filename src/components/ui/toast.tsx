"use client";

import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { cn } from "@/lib/cn";

export type ToastTone = "info" | "success" | "error";

export type ToastOptions = {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** Milliseconds before it disappears; 0 keeps it until closed. */
  duration?: number;
};

type ToastItem = Required<Omit<ToastOptions, "description">> & {
  id: number;
  description?: string;
  /** Closed, and on its way out. */
  leaving: boolean;
};

type ToastContextValue = {
  toast: (options: ToastOptions) => number;
  dismiss: (id: number) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_VISIBLE = 3;
const DEFAULT_DURATION = 5000;
/** As long as the way out takes below. */
const LEAVE_MS = 180;

/** `const { toast } = useToast(); toast({ title: "Đã thêm vào giỏ" })` */
export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside <ToastProvider>");
  return value;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, leaving: true } : item,
      ),
    );
    window.setTimeout(
      () => setItems((current) => current.filter((item) => item.id !== id)),
      LEAVE_MS,
    );
  }, []);

  const toast = useCallback((options: ToastOptions) => {
    const id = nextId.current++;
    setItems((current) =>
      [
        ...current,
        {
          id,
          title: options.title,
          description: options.description,
          tone: options.tone ?? "info",
          duration: options.duration ?? DEFAULT_DURATION,
          leaving: false,
        },
      ].slice(-MAX_VISIBLE),
    );
    return id;
  }, []);

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster items={items} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

const toneStyles: Record<
  ToastTone,
  { bar: string; icon: typeof Info; label: string }
> = {
  info: { bar: "bg-paper", icon: Info, label: "Thông báo" },
  success: { bar: "bg-ok", icon: CircleCheck, label: "Thành công" },
  error: { bar: "bg-danger", icon: CircleAlert, label: "Lỗi" },
};

/**
 * The live regions are always in the DOM (empty when idle) so screen readers
 * announce toasts as they are added (PLAN Phase 9: aria-live for toasts).
 */
function Toaster({
  items,
  onDismiss,
}: {
  items: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  return (
    <section
      aria-label="Thông báo"
      className="pointer-events-none fixed inset-x-0 bottom-[var(--bottom-bar,0px)] z-50 flex flex-col items-stretch p-4 sm:inset-x-auto sm:right-0 sm:w-96 print:hidden [&>ol+ol:not(:empty)]:mt-2"
    >
      <ol
        aria-live="polite"
        aria-relevant="additions text"
        className="flex flex-col gap-2"
      >
        {items
          .filter((item) => item.tone !== "error")
          .map((item) => (
            <ToastCard key={item.id} item={item} onDismiss={onDismiss} />
          ))}
      </ol>
      <ol
        aria-live="assertive"
        aria-relevant="additions text"
        className="flex flex-col gap-2"
      >
        {items
          .filter((item) => item.tone === "error")
          .map((item) => (
            <ToastCard key={item.id} item={item} onDismiss={onDismiss} />
          ))}
      </ol>
    </section>
  );
}

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const [paused, setPaused] = useState(false);
  const tone = toneStyles[item.tone];
  const Icon = tone.icon;

  useEffect(() => {
    if (item.duration <= 0 || paused) return;
    const timer = window.setTimeout(() => onDismiss(item.id), item.duration);
    return () => window.clearTimeout(timer);
  }, [item.id, item.duration, paused, onDismiss]);

  return (
    <li
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cn(
        "pointer-events-auto relative flex animate-rise-in items-start gap-3 overflow-hidden rounded-xs border border-ink bg-ink py-3 pr-2 pl-4 text-paper transition-[translate,opacity] duration-180 ease-in",
        item.leaving && "pointer-events-none translate-x-8 opacity-0",
      )}
    >
      <span
        aria-hidden
        className={cn("absolute inset-y-0 left-0 w-1", tone.bar)}
      />
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm leading-5 font-semibold">
          <span className="sr-only">{tone.label}: </span>
          {item.title}
        </p>
        {item.description ? (
          <p className="text-sm leading-5 opacity-85">{item.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Đóng thông báo"
        className="-my-1 inline-flex size-8 shrink-0 items-center justify-center rounded-xs text-paper hover:bg-paper/15 focus-visible:outline-paper pointer-coarse:size-10"
      >
        <X aria-hidden className="size-4" />
      </button>
    </li>
  );
}
