"use client";

import { useState, type ReactNode } from "react";

import { Alert } from "@/components/ui/alert";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

import { AdminFields, type FieldSpec } from "./fields";
import { useAdminForm, type AdminFormAction } from "./use-admin-form";

export type ActionDialogProps = {
  /** Text of the button that opens the dialog, and its look. */
  trigger: string;
  /** Says which row it is about, for screen readers. */
  triggerLabel?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  title: string;
  description?: ReactNode;
  action: AdminFormAction;
  /** Values sent along, e.g. the id of the record. */
  hidden?: Readonly<Record<string, string | number>>;
  fields?: ReadonlyArray<FieldSpec>;
  submitLabel: string;
  /** Hard to undo: red button. */
  danger?: boolean;
  wide?: boolean;
  children?: ReactNode;
  /** Runs after saving, for callers that are client components. */
  onSaved?: () => void;
};

/**
 * Button + dialog + form for one admin action: a confirmation, a reason, or
 * a short form. Closes when the server has saved it.
 */
export function ActionDialog({
  trigger,
  triggerLabel,
  variant = "secondary",
  size = "sm",
  title,
  description,
  wide = false,
  onSaved,
  ...form
}: ActionDialogProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={() => setOpen(true)}
        aria-label={triggerLabel}
        aria-haspopup="dialog"
      >
        {trigger}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={title}
        description={description}
        size={wide ? "lg" : "md"}
      >
        {/* Mounted only while open, so every opening starts clean. */}
        <DialogForm
          {...form}
          onClose={close}
          onDone={() => {
            close();
            onSaved?.();
          }}
        />
      </Dialog>
    </>
  );
}

function DialogForm({
  action,
  hidden = {},
  fields = [],
  submitLabel,
  danger = false,
  children,
  onClose,
  onDone,
}: Pick<
  ActionDialogProps,
  "action" | "hidden" | "fields" | "submitLabel" | "danger" | "children"
> & { onClose: () => void; onDone: () => void }) {
  const { formProps, pending, failure, errors } = useAdminForm(action, onDone);
  const known = new Set(fields.map((field) => field.name));
  // A message that no field on screen shows, e.g. about a hidden value.
  const general =
    failure && !Object.keys(errors).some((name) => known.has(name));

  return (
    <form {...formProps} className="flex flex-col gap-5">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {general ? (
        <Alert tone="danger" tabIndex={-1}>
          {failure.error}
        </Alert>
      ) : null}
      {children}
      {fields.length > 0 ? (
        <AdminFields fields={fields} errors={errors} />
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onClose}>
          Đóng
        </Button>
        <Button
          type="submit"
          variant={danger ? "danger" : "primary"}
          loading={pending}
          loadingLabel="Đang lưu"
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
