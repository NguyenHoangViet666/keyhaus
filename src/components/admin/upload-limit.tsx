"use client";

import { createContext, useContext, type ReactNode } from "react";

const UploadLimit = createContext(2);

/** Hands `UPLOAD_MAX_MB` to the upload fields. */
export function UploadLimitProvider({
  megabytes,
  children,
}: {
  megabytes: number;
  children: ReactNode;
}) {
  return <UploadLimit value={megabytes}>{children}</UploadLimit>;
}

export const useUploadLimit = (): number => useContext(UploadLimit);
