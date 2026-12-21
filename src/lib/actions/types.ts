/**
 * Shared return type of every Server Action (PLAN 3.2).
 *
 * `values` is an optional extra on failures: the non-secret fields the user
 * typed, so a form can put them back after React resets it (never passwords).
 */
export type ActionFailure = {
  ok: false;
  error: string;
  fieldErrors?: Record<string, string[]>;
  values?: Record<string, string>;
};

export type ActionResult<T = void> =
  { ok: true; data: T; message?: string } | ActionFailure;

/** `useActionState` value: `null` until the form has been submitted once. */
export type FormState<T = void> = ActionResult<T> | null;

export function fail(
  error: string,
  extra: Pick<ActionFailure, "fieldErrors" | "values"> = {},
): ActionFailure {
  return { ok: false, error, ...extra };
}

/** Generic message for invalid input, shown above the fields. */
export const INVALID_INPUT = "Kiểm tra lại các ô được đánh dấu.";
