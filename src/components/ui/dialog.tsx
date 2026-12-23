"use client";

import { X } from "lucide-react";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/cn";

import { buttonClasses } from "./button";
import { useModalDialog } from "./use-modal-dialog";

export type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Action row, e.g. Cancel + Confirm buttons. */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** For confirmations that must be answered with a button. */
  dismissible?: boolean;
  className?: string;
};

const widths = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
} as const;

/** Modal on the native <dialog> element (PLAN Phase 2). */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  dismissible = true,
  className,
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const close = dismissible ? onClose : () => {};
  const { ref, onBackdropClick } = useModalDialog(open, close);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClick={onBackdropClick}
      className={cn(
        "m-auto w-[calc(100%-2rem)] rounded-xs border border-ink bg-paper p-0 text-ink shadow-overlay backdrop:bg-overlay open:animate-rise-in",
        widths[size],
        className,
      )}
    >
      {open ? (
        <div className="flex max-h-[calc(100dvh-4rem)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-rule px-5 py-4">
            <div className="flex flex-col gap-1">
              <h2 id={titleId} className="text-lg leading-6">
                {title}
              </h2>
              {description ? (
                <p id={descriptionId} className="text-sm text-ink-2">
                  {description}
                </p>
              ) : null}
            </div>
            {dismissible ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className={buttonClasses({
                  variant: "ghost",
                  size: "icon",
                  className: "-mt-1 -mr-2 size-9 pointer-coarse:-mt-2",
                })}
              >
                <X aria-hidden />
              </button>
            ) : null}
          </div>
          {children ? (
            <div className="relative overflow-y-auto px-5 py-4 text-sm leading-6">
              {children}
            </div>
          ) : null}
          {footer ? (
            <div className="flex flex-col-reverse gap-2 border-t border-rule px-5 py-4 sm:flex-row sm:justify-end">
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
