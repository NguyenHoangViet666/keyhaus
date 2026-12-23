"use client";

import { useEffect, useRef, type MouseEvent } from "react";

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
