"use client";

import { ErrorView } from "@/components/system/error-view";

/** Keeps the admin menu when one page or action fails. */
export default function AdminError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorView error={error} retry={retry} />;
}
