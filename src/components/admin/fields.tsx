"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, type SelectOption } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

import { ImageField } from "./image-field";

/**
 * Fields of the small admin forms, described as data so that a Server
 * Component can hand them to a dialog. Values are strings, the way a form
 * sends them; `defaultValue` of a checkbox is "on" or "".
 */
export type FieldSpec = {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  defaultValue?: string;
  /** Takes half of the row on wide screens. */
  half?: boolean;
} & (
  | { type: "text"; maxLength?: number; mono?: boolean; placeholder?: string }
  /** Whole number; `signed` allows a minus. */
  | { type: "number"; signed?: boolean; placeholder?: string }
  | { type: "textarea"; rows?: number; maxLength?: number }
  | {
      type: "select";
      options: ReadonlyArray<SelectOption>;
      placeholder?: string;
    }
  | { type: "checkbox" }
  /** Vietnam time. */
  | { type: "datetime" }
  | { type: "image" }
);

export function AdminFields({
  fields,
  errors,
}: {
  fields: ReadonlyArray<FieldSpec>;
  errors: Readonly<Record<string, string[]>>;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {fields.map((field) => (
        <AdminField key={field.name} field={field} error={errors[field.name]} />
      ))}
    </div>
  );
}

function AdminField({
  field,
  error,
}: {
  field: FieldSpec;
  error: string[] | undefined;
}) {
  const className = cn(!field.half && "sm:col-span-2");
  if (field.type === "checkbox") {
    return (
      <Checkbox
        name={field.name}
        label={field.label}
        description={error?.[0] ?? field.hint}
        defaultChecked={field.defaultValue === "on"}
        aria-invalid={error ? true : undefined}
        className={className}
      />
    );
  }
  const shared = { name: field.name, defaultValue: field.defaultValue };
  return (
    <Field
      label={field.label}
      hint={field.hint}
      error={error}
      required={field.required}
      className={className}
    >
      {field.type === "text" ? (
        <Input
          {...shared}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          className={field.mono ? "font-mono" : undefined}
          autoComplete="off"
        />
      ) : field.type === "number" ? (
        <Input
          {...shared}
          inputMode={field.signed ? "text" : "numeric"}
          placeholder={field.placeholder}
          className="font-mono tabular"
          autoComplete="off"
          maxLength={15}
        />
      ) : field.type === "textarea" ? (
        <Textarea
          {...shared}
          rows={field.rows ?? 4}
          maxLength={field.maxLength}
        />
      ) : field.type === "select" ? (
        <Select
          {...shared}
          options={field.options}
          placeholder={field.placeholder}
        />
      ) : field.type === "datetime" ? (
        <Input {...shared} type="datetime-local" className="font-mono" />
      ) : (
        <ImageField {...shared} label={field.label} />
      )}
    </Field>
  );
}
