"use client";

import { startTransition, useActionState, useRef, type FormEvent } from "react";

import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useToast } from "@/components/ui/toast";
import type {
  ActionFailure,
  ActionResult,
  FormState,
} from "@/lib/actions/types";

export type AdminFormAction<T = void> = (
  previous: FormState<T>,
  formData: FormData,
) => Promise<ActionResult<T>>;

/**
 * State of an admin form: message after saving, errors next to the fields,
 * focus on the first problem. Submitting by hand keeps what was typed when
 * the server refuses; a plain form action would clear the fields.
 */
export function useAdminForm<T>(
  serverAction: AdminFormAction<T>,
  onSaved?: (data: T) => void,
  /** Runs before the focus moves, e.g. to open the tab with the problem. */
  onRefused?: (failure: ActionFailure) => void,
) {
  const { toast } = useToast();
  const ref = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState<FormState<T>, FormData>(
    async (previous, formData) => {
      const result = await serverAction(previous, formData);
      if (result.ok) {
        toast({ tone: "success", title: result.message ?? "Đã lưu." });
        onSaved?.(result.data);
      } else {
        onRefused?.(result);
      }
      return result;
    },
    null,
  );
  useFocusFirstError(ref, state);
  const failure = state?.ok === false ? state : null;

  return {
    formProps: {
      ref,
      action: dispatch,
      noValidate: true,
      onSubmit: (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (pending) return;
        const formData = new FormData(event.currentTarget);
        startTransition(() => dispatch(formData));
      },
    },
    pending,
    failure,
    errors: failure?.fieldErrors ?? {},
  };
}
