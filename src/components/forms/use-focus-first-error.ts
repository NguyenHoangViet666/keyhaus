"use client";

import { useEffect, type RefObject } from "react";

/**
 * After a failed submit, moves focus to the first invalid field, or to the
 * form's alert when no single field is at fault, so keyboard and screen
 * reader users land on the problem (WCAG 3.3.1).
 */
export function useFocusFirstError(
  formRef: RefObject<HTMLElement | null>,
  state: unknown,
): void {
  useEffect(() => {
    const form = formRef.current;
    if (!form || !state || (state as { ok?: boolean }).ok !== false) return;
    const target =
      form.querySelector<HTMLElement>(
        "[aria-invalid='true'], fieldset[data-invalid] input:enabled",
      ) ?? form.querySelector<HTMLElement>("[role='alert']");
    target?.focus();
  }, [formRef, state]);
}
