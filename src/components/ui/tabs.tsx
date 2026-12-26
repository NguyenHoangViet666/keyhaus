"use client";

import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { EASE_TRAVEL, motionAllowed } from "@/components/motion/motion";
import { cn } from "@/lib/cn";

type TabsContextValue = {
  baseId: string;
  value: string;
  select: (value: string) => void;
};

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabs(component: string): TabsContextValue {
  const context = useContext(TabsContext);
  if (!context) throw new Error(`<${component}> must be inside <Tabs>`);
  return context;
}

const tabId = (baseId: string, value: string) => `${baseId}-tab-${value}`;
const panelId = (baseId: string, value: string) => `${baseId}-panel-${value}`;

export type TabsProps = {
  /** Uncontrolled initial tab. */
  defaultValue?: string;
  /** Controlled tab; pair with onValueChange. */
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  children: ReactNode;
};

/**
 * WAI-ARIA tabs: arrow keys move between tabs, Home/End jump, the active tab
 * is the only one in the Tab order. Hidden panels stay mounted (hidden attr)
 * so a form split across tabs still submits every field (admin product form).
 */
export function Tabs({
  defaultValue = "",
  value: controlled,
  onValueChange,
  className,
  children,
}: TabsProps) {
  const baseId = useId();
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const value = controlled ?? uncontrolled;
  const select = (next: string) => {
    if (controlled === undefined) setUncontrolled(next);
    onValueChange?.(next);
  };
  return (
    <TabsContext.Provider value={{ baseId, value, select }}>
      <div className={cn("flex flex-col", className)}>{children}</div>
    </TabsContext.Provider>
  );
}

export function TabList({
  className,
  children,
  ...props
}: ComponentProps<"div"> & { "aria-label": string }) {
  const listRef = useRef<HTMLDivElement>(null);
  const { value } = useTabs("TabList");
  const lastTab = useRef<HTMLElement | null>(null);

  // The line under the new tab starts under the old one and slides over.
  useLayoutEffect(() => {
    const tab = listRef.current?.querySelector<HTMLElement>(
      "[role='tab'][aria-selected='true']",
    );
    const from = lastTab.current;
    lastTab.current = tab ?? null;
    if (!tab || !from || from === tab || !motionAllowed()) return;
    const shift = from.offsetLeft - tab.offsetLeft;
    const scale = from.offsetWidth / Math.max(tab.offsetWidth, 1);
    tab.animate(
      [
        { transform: `translateX(${shift}px) scaleX(${scale})` },
        { transform: "none" },
      ],
      { duration: 260, easing: EASE_TRAVEL, pseudoElement: "::after" },
    );
  }, [value]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role="tab"]:not(:disabled)',
      ),
    );
    const index = tabs.findIndex((tab) => tab === document.activeElement);
    if (index === -1) return;
    const targets: Record<string, number> = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    tabs[target]?.focus();
    tabs[target]?.click();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      onKeyDown={onKeyDown}
      className={cn(
        "flex [scrollbar-width:none] overflow-x-auto border-b border-rule",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Tab({
  value,
  className,
  children,
  ...props
}: Omit<ComponentProps<"button">, "value" | "role"> & { value: string }) {
  const { baseId, value: active, select } = useTabs("Tab");
  const selected = active === value;
  return (
    <button
      type="button"
      role="tab"
      id={tabId(baseId, value)}
      aria-selected={selected}
      aria-controls={panelId(baseId, value)}
      tabIndex={selected ? 0 : -1}
      onClick={() => select(value)}
      className={cn(
        "relative -mb-px inline-flex h-11 shrink-0 items-center gap-2 px-4 text-sm font-medium whitespace-nowrap transition-colors duration-150 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left focus-visible:-outline-offset-2",
        selected ? "text-ink after:bg-ink" : "text-ink-2 hover:text-ink",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function TabPanel({
  value,
  className,
  ...props
}: Omit<ComponentProps<"div">, "role"> & { value: string }) {
  const { baseId, value: active } = useTabs("TabPanel");
  return (
    <div
      role="tabpanel"
      id={panelId(baseId, value)}
      aria-labelledby={tabId(baseId, value)}
      hidden={active !== value}
      tabIndex={0}
      className={cn("pt-4 focus-visible:outline-offset-4", className)}
      {...props}
    />
  );
}
