"use client";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PRODUCT_LIMITS as LIMITS } from "@/lib/domain/product-rules";

import type { PanelProps } from "./product-editor";

export function SeoPanel({
  draft,
  change,
  errors,
  shopUrl,
}: PanelProps & { shopUrl: string }) {
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Field
        label="Tiêu đề trang"
        error={errors.seoTitle}
        hint={`Để trống thì dùng tên sản phẩm. Google hiện khoảng 60 ký tự, đang có ${draft.seoTitle.length}.`}
      >
        <Input
          value={draft.seoTitle}
          maxLength={LIMITS.seoTitle}
          placeholder={draft.name}
          onChange={(event) => change({ seoTitle: event.target.value })}
        />
      </Field>
      <Field
        label="Mô tả trang"
        error={errors.seoDescription}
        hint={`Để trống thì dùng mô tả ngắn. Google hiện khoảng 160 ký tự, đang có ${draft.seoDescription.length}.`}
      >
        <Textarea
          value={draft.seoDescription}
          maxLength={LIMITS.seoDescription}
          placeholder={draft.shortDescription}
          rows={3}
          onChange={(event) => change({ seoDescription: event.target.value })}
        />
      </Field>
      <section
        aria-label="Xem trước kết quả tìm kiếm"
        className="flex flex-col gap-1 border border-rule p-4"
      >
        <p className="font-mono text-xs break-all text-ink-2">
          {shopUrl}/p/{draft.slug || "duong-dan"}
        </p>
        <p className="text-lg leading-6 font-medium break-words">
          {draft.seoTitle || draft.name || "Tên sản phẩm"} · KeyHaus
        </p>
        <p className="line-clamp-2 text-sm leading-6 text-ink-2">
          {draft.seoDescription || draft.shortDescription || "Chưa có mô tả."}
        </p>
      </section>
    </div>
  );
}
