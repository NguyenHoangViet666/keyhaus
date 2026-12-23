"use client";

import Image from "next/image";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { FieldError, useFieldControl } from "@/components/ui/field";

import { IMAGE_TYPES, useImageUpload } from "./use-image-upload";

/** One picture inside a form: uploads at once, sends its address along. */
export function ImageField({
  name,
  defaultValue = "",
  label,
}: {
  name: string;
  defaultValue?: string;
  label: string;
}) {
  const [url, setUrl] = useState(defaultValue);
  const { upload, busy, problems, limit } = useImageUpload((image) =>
    setUrl(image.url),
  );
  const { controlProps } = useFieldControl({});

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name={name} value={url} />
      {url ? (
        <div className="flex items-end gap-3">
          <Image
            src={url}
            alt={`${label} đang dùng`}
            width={192}
            height={96}
            className="h-24 w-48 border border-rule bg-photo object-contain"
          />
          <Button variant="ghost" size="sm" onClick={() => setUrl("")}>
            Bỏ ảnh
          </Button>
        </div>
      ) : null}
      <input
        {...controlProps}
        type="file"
        accept={IMAGE_TYPES}
        disabled={busy}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          void upload(files.slice(0, 1));
        }}
        className="w-full text-sm file:mr-3 file:h-10 file:cursor-pointer file:rounded-xs file:border file:border-solid file:border-ink file:bg-transparent file:px-4 file:text-sm file:font-medium file:text-ink"
      />
      <p className="text-xs text-ink-2" aria-live="polite">
        {busy
          ? "Đang tải ảnh lên"
          : `JPG, PNG hoặc WebP, tối đa ${limit.toLocaleString("vi-VN")} MB.`}
      </p>
      <FieldError role="alert">{problems[0]}</FieldError>
    </div>
  );
}
