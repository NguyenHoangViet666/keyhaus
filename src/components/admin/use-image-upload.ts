"use client";

import { useState } from "react";

import { uploadImageAction } from "@/lib/actions/admin/uploads";

import { useUploadLimit } from "./upload-limit";

export const IMAGE_TYPES = "image/jpeg,image/png,image/webp";

export type UploadedImage = { url: string; width: number; height: number };

/**
 * Sends images one at a time: a request has room for one, and the first
 * problem is told with the name of its file while the others go on.
 */
export function useImageUpload(onUploaded: (image: UploadedImage) => void) {
  const limit = useUploadLimit();
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  const upload = async (files: ReadonlyArray<File>) => {
    if (busy || files.length === 0) return;
    setBusy(true);
    setProblems([]);
    for (const file of files) {
      const report = (message: string) =>
        setProblems((list) => [...list, `${file.name}: ${message}`]);
      // The server checks again; this spares the wait for a refusal.
      if (file.size > limit * 1024 * 1024) {
        report(`nặng quá ${limit.toLocaleString("vi-VN")} MB.`);
        continue;
      }
      const formData = new FormData();
      formData.set("file", file);
      try {
        const result = await uploadImageAction(null, formData);
        if (result.ok) onUploaded(result.data);
        else report(result.error);
      } catch {
        report("chưa tải lên được, thử lại.");
      }
    }
    setBusy(false);
  };

  return { upload, busy, problems, limit };
}
