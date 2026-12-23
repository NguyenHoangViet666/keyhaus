"use client";

import { useState } from "react";

import { Markdown } from "@/components/catalog/markdown";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Choice } from "@/lib/data/admin/products";
import { PRODUCT_STATUSES } from "@/lib/domain/enums";
import {
  PRODUCT_LIMITS as LIMITS,
  PRODUCT_STATUS_LABELS,
} from "@/lib/domain/product-rules";
import { slugify } from "@/lib/domain/text";

import type { PanelProps } from "./product-editor";

export function InfoPanel({
  draft,
  change,
  errors,
  brands,
  categories,
}: PanelProps & {
  brands: ReadonlyArray<Choice>;
  categories: ReadonlyArray<Choice>;
}) {
  const [preview, setPreview] = useState(false);
  const isNew = draft.id === null;

  return (
    <div className="grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2">
      <Field
        label="Tên sản phẩm"
        required
        error={errors.name}
        className="sm:col-span-2"
      >
        <Input
          value={draft.name}
          maxLength={LIMITS.name}
          onChange={(event) => {
            const name = event.target.value;
            // The address follows the name until somebody writes their own.
            const follows = isNew && draft.slug === slugify(draft.name);
            change(follows ? { name, slug: slugify(name) } : { name });
          }}
        />
      </Field>
      <Field
        label="Đường dẫn"
        required
        error={errors.slug}
        hint={
          isNew
            ? "Phần cuối của địa chỉ trang: /p/ban-phim-75"
            : "Đổi đường dẫn thì link cũ khách đã lưu không mở được nữa."
        }
        className="sm:col-span-2"
      >
        <Input
          value={draft.slug}
          maxLength={LIMITS.slug}
          onChange={(event) => change({ slug: event.target.value })}
          className="font-mono"
          autoComplete="off"
          spellCheck={false}
        />
      </Field>
      <Field label="Thương hiệu" required error={errors.brandId}>
        <Select
          value={draft.brandId}
          onChange={(event) => change({ brandId: event.target.value })}
          options={brands}
          placeholder="Chọn thương hiệu"
        />
      </Field>
      <Field label="Danh mục" required error={errors.categoryId}>
        <Select
          value={draft.categoryId}
          onChange={(event) => change({ categoryId: event.target.value })}
          options={categories}
          placeholder="Chọn danh mục"
        />
      </Field>
      <Field
        label="Trạng thái"
        required
        error={errors.status}
        hint="Chỉ sản phẩm đang bán mới hiện ngoài cửa hàng."
      >
        <Select
          value={draft.status}
          onChange={(event) => {
            const status = PRODUCT_STATUSES.find(
              (value) => value === event.target.value,
            );
            if (status) change({ status });
          }}
          options={PRODUCT_STATUSES.map((value) => ({
            value,
            label: PRODUCT_STATUS_LABELS[value],
          }))}
        />
      </Field>
      <Field
        label="Mô tả ngắn"
        error={errors.shortDescription}
        hint={`Một hai câu dưới tên sản phẩm. ${draft.shortDescription.length}/${LIMITS.shortDescription} ký tự.`}
        className="sm:col-span-2"
      >
        <Textarea
          value={draft.shortDescription}
          maxLength={LIMITS.shortDescription}
          rows={2}
          onChange={(event) => change({ shortDescription: event.target.value })}
        />
      </Field>
      <div className="flex flex-col gap-2 sm:col-span-2">
        {preview ? (
          <section
            aria-label="Xem trước mô tả"
            className="min-h-40 border border-rule p-4"
          >
            <Markdown source={draft.description || "Chưa có mô tả."} />
          </section>
        ) : (
          <Field
            label="Mô tả"
            error={errors.description}
            hint="Markdown: ## tiêu đề, **đậm**, *nghiêng*, dòng bắt đầu bằng - là danh sách, [chữ](link)."
          >
            <Textarea
              value={draft.description}
              maxLength={LIMITS.description}
              rows={14}
              onChange={(event) => change({ description: event.target.value })}
              className="font-mono"
            />
          </Field>
        )}
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          aria-pressed={preview}
          onClick={() => setPreview(!preview)}
        >
          {preview ? "Sửa tiếp mô tả" : "Xem trước mô tả"}
        </Button>
      </div>
    </div>
  );
}
