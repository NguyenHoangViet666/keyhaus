"use client";

import { ErrorView } from "@/components/system/error-view";

/** Errors inside a shop page keep the header and footer around them. */
export default function ShopError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorView error={error} retry={retry} />;
}
