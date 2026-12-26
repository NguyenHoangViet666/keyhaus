"use client";

import { X } from "lucide-react";
import { useId, useMemo, type ReactNode } from "react";

import { cn } from "@/lib/cn";

import { buttonClasses } from "./button";
import { useDialogContent, useModalDialog } from "./use-modal-dialog";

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
  const content = useMemo(
    () => ({ title, description, children, footer }),
    [title, description, children, footer],
  );
  const { content: shown, session } = useDialogContent(open, content);

  return (
    <dialog
      ref={ref}
      // On its way out it is only a picture.
      inert={!open}
      aria-labelledby={titleId}
      aria-describedby={shown?.description ? descriptionId : undefined}
      onClick={onBackdropClick}
      className={cn(
        "modal-motion m-auto w-[calc(100%-2rem)] rounded-xs border border-ink bg-paper p-0 text-ink shadow-overlay [--away:0_10px] backdrop:bg-overlay",
        widths[size],
        className,
      )}
    >
      {shown ? (
        <div key={session} className="flex max-h-[calc(100dvh-4rem)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-rule px-5 py-4">
            <div className="flex flex-col gap-1">
              <h2 id={titleId} className="text-lg leading-6">
                {shown.title}
              </h2>
              {shown.description ? (
                <p id={descriptionId} className="text-sm text-ink-2">
                  {shown.description}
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
          {shown.children ? (
            <div className="relative overflow-y-auto px-5 py-4 text-sm leading-6">
              {shown.children}
            </div>
          ) : null}
          {shown.footer ? (
            <div className="flex flex-col-reverse gap-2 border-t border-rule px-5 py-4 sm:flex-row sm:justify-end">
              {shown.footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
