"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";

/** A little longer than the way out in globals.css (`modal-motion`). */
const LEAVE_MS = 200;

/**
 * What a dialog shows. It keeps its last content while it moves away, when
 * the parent may already have forgotten what it was about. `session` counts
 * the openings: as a `key` it gives every opening a fresh form.
 *
 * `content` must keep its identity while nothing in it changes (useMemo).
 */
export function useDialogContent<T extends object>(open: boolean, content: T) {
  const [shown, setShown] = useState<{
    open: boolean;
    content: T | null;
    session: number;
  }>({ open, content: open ? content : null, session: 0 });

  // Set while rendering, so the screen is never one render behind.
  if (open && (!shown.open || shown.content !== content)) {
    const session = shown.session + (shown.open ? 0 : 1);
    setShown({ open, content, session });
  } else if (!open && shown.open) {
    setShown({ ...shown, open });
  }

  useEffect(() => {
    if (open) return;
    const timer = window.setTimeout(
      () =>
        setShown((now) =>
          now.open || now.content === null ? now : { ...now, content: null },
        ),
      LEAVE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [open]);

  return shown;
}

/**
 * Drives a native <dialog> from React state: `showModal()` gives focus
 * trapping, Esc handling, `inert` page and top-layer stacking for free.
 * Esc, the close button and a click on the backdrop all call `onClose`;
 * the parent owns `open`.
 */
export function useModalDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!open) return;
    if (!dialog.open) dialog.showModal();
    // Also runs when the page is left: Next.js keeps the old route mounted but
    // hidden, and a modal left open there would make the new page inert.
    return () => dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // Esc fires `cancel`; keep React state in charge of closing.
    const handleCancel = (event: Event) => {
      // A file picker that is closed again bubbles a `cancel` of its own.
      if (event.target !== dialog) return;
      event.preventDefault();
      onCloseRef.current();
    };
    dialog.addEventListener("cancel", handleCancel);
    return () => dialog.removeEventListener("cancel", handleCancel);
  }, []);

  /** A click whose target is the <dialog> itself landed on the backdrop. */
  const onBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onCloseRef.current();
  };

  return { ref, onBackdropClick };
}
