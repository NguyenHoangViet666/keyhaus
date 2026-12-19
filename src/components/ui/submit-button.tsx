"use client";

import { useFormStatus } from "react-dom";

import { Button, type ButtonProps } from "./button";

/**
 * Submit button for `<form action={serverAction}>`: shows the spinner and
 * blocks double submits while the action runs (PLAN 8.1 "chống bấm 2 lần").
 */
export function SubmitButton({ loading, ...props }: Omit<ButtonProps, "type">) {
  const { pending } = useFormStatus();
  return <Button type="submit" loading={loading || pending} {...props} />;
}
