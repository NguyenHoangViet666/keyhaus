"use client";

import {
  createContext,
  useContext,
  useId,
  type ComponentProps,
  type ReactNode,
} from "react";

import { cn } from "@/lib/cn";

type FieldContextValue = {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
};

const FieldContext = createContext<FieldContextValue | null>(null);

/**
 * Props a control (Input, Select, Textarea) needs to be wired to its Field:
 * id for the <label>, aria-describedby for hint + error, aria-invalid.
 */
export function useFieldControl(props: {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: ComponentProps<"input">["aria-invalid"];
  required?: boolean;
  invalid?: boolean;
}) {
  const field = useContext(FieldContext);
  const describedBy =
    [field?.describedBy, props["aria-describedby"]].filter(Boolean).join(" ") ||
    undefined;
  const invalid = Boolean(props.invalid || field?.invalid);
  return {
    invalid,
    controlProps: {
      id: props.id ?? field?.id,
      "aria-describedby": describedBy,
      "aria-invalid": invalid || props["aria-invalid"] || undefined,
      required: props.required ?? (field?.required || undefined),
    },
  };
}

export function Label({
  className,
  required,
  children,
  ...props
}: ComponentProps<"label"> & { required?: boolean }) {
  return (
    <label
      className={cn("text-sm leading-5 font-medium text-ink", className)}
      {...props}
    >
      {children}
      {required ? (
        <span aria-hidden className="ml-0.5 text-danger-text">
          *
        </span>
      ) : null}
    </label>
  );
}

export function FieldHint({ className, ...props }: ComponentProps<"p">) {
  return (
    <p className={cn("text-xs leading-5 text-ink-2", className)} {...props} />
  );
}

export function FieldError({
  className,
  children,
  ...props
}: ComponentProps<"p">) {
  if (!children) return null;
  return (
    <p
      className={cn(
        "text-xs leading-5 font-medium text-danger-text",
        className,
      )}
      {...props}
    >
      {children}
    </p>
  );
}

export type FieldProps = {
  label: ReactNode;
  /** Extra help under the control, linked with aria-describedby. */
  hint?: ReactNode;
  /** Error text (string or zod fieldErrors array); marks the control invalid. */
  error?: string | ReadonlyArray<string> | null;
  required?: boolean;
  /** Set when the control needs a known id (e.g. tests). Defaults to useId(). */
  id?: string;
  className?: string;
  children: ReactNode;
};

/**
 * Label + control + hint + error, wired for screen readers.
 * `<Field label="Email" error={errors.email}><Input name="email" /></Field>`
 */
export function Field({
  label,
  hint,
  error,
  required = false,
  id,
  className,
  children,
}: FieldProps) {
  const autoId = useId();
  const controlId = id ?? autoId;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorText = typeof error === "string" ? error : error?.[0];
  const errorId = errorText ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <FieldContext.Provider
      value={{
        id: controlId,
        describedBy,
        invalid: Boolean(errorText),
        required,
      }}
    >
      <div className={cn("flex flex-col gap-1.5", className)}>
        <Label htmlFor={controlId} required={required}>
          {label}
        </Label>
        {children}
        {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
        <FieldError id={errorId}>{errorText}</FieldError>
      </div>
    </FieldContext.Provider>
  );
}

/**
 * Group of checkboxes or radios with a visible legend (e.g. payment method).
 */
export function Fieldset({
  legend,
  hint,
  error,
  className,
  children,
  ...props
}: Omit<ComponentProps<"fieldset">, "children"> & {
  legend: ReactNode;
  hint?: ReactNode;
  error?: string | ReadonlyArray<string> | null;
  children: ReactNode;
}) {
  const autoId = useId();
  const errorText = typeof error === "string" ? error : error?.[0];
  const hintId = hint ? `${autoId}-hint` : undefined;
  const errorId = errorText ? `${autoId}-error` : undefined;
  return (
    <fieldset
      aria-describedby={
        [hintId, errorId].filter(Boolean).join(" ") || undefined
      }
      data-invalid={errorText ? "" : undefined}
      className={cn("flex min-w-0 flex-col gap-2", className)}
      {...props}
    >
      <legend className="mb-1 text-sm leading-5 font-medium text-ink">
        {legend}
      </legend>
      {children}
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      <FieldError id={errorId}>{errorText}</FieldError>
    </fieldset>
  );
}
