"use client";

import { X } from "lucide-react";
import { useId, useMemo, type ReactNode } from "react";

import { cn } from "@/lib/cn";

import { buttonClasses } from "./button";
import { useDialogContent, useModalDialog } from "./use-modal-dialog";

export type DrawerProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  side?: "left" | "right";
  children?: ReactNode;
  /** Sticky bottom area, e.g. mini cart subtotal + checkout button. */
  footer?: ReactNode;
  className?: string;
};

/**
 * Side panel for the mini cart and the mobile menu, on a native <dialog>
 * so focus stays inside and Esc closes it.
 */
export function Drawer({
  open,
  onClose,
  title,
  side = "right",
  children,
  footer,
  className,
}: DrawerProps) {
  const titleId = useId();
  const { ref, onBackdropClick } = useModalDialog(open, onClose);
  const content = useMemo(
    () => ({ title, children, footer }),
    [title, children, footer],
  );
  const { content: shown, session } = useDialogContent(open, content);

  return (
    <dialog
      ref={ref}
      // On its way out it is only a picture.
      inert={!open}
      aria-labelledby={titleId}
      onClick={onBackdropClick}
      className={cn(
        "modal-motion fixed inset-y-0 m-0 h-dvh max-h-none w-[min(24rem,calc(100vw-3rem))] max-w-none border-rule bg-paper p-0 text-ink shadow-overlay [--opacity-away:1] backdrop:bg-overlay",
        side === "right"
          ? "right-0 left-auto border-l [--away:100%_0]"
          : "right-auto left-0 border-r [--away:-100%_0]",
        className,
      )}
    >
      {shown ? (
        <div key={session} className="flex h-full flex-col">
          <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-rule pr-2 pl-5">
            <h2 id={titleId} className="text-base leading-6">
              {shown.title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className={buttonClasses({ variant: "ghost", size: "icon" })}
            >
              <X aria-hidden />
            </button>
          </div>
          {/* `relative` keeps sr-only (absolute) texts inside the scroll area. */}
          <div className="relative min-h-0 flex-1 overflow-y-auto">
            {shown.children}
          </div>
          {shown.footer ? (
            <div className="shrink-0 border-t border-rule px-5 py-4">
              {shown.footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
