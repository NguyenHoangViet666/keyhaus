"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PRODUCT_LIMITS as LIMITS } from "@/lib/domain/product-rules";

import { moveItem, newKey, type SpecDraft } from "./draft";
import type { PanelProps } from "./product-editor";

/** Rows of the spec table on the product page. */
export function SpecsPanel({ draft, change, errors }: PanelProps) {
  const { specs } = draft;
  const edit = (key: string, patch: Partial<SpecDraft>) =>
    change({
      specs: specs.map((spec) =>
        spec.key === key ? { ...spec, ...patch } : spec,
      ),
    });
  const groups = [...new Set(specs.map((spec) => spec.group))].filter(Boolean);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-2">
        Các dòng cùng nhóm hiện chung một bảng trong trang sản phẩm và trang so
        sánh.
      </p>
      <datalist id="spec-groups">
        {groups.map((group) => (
          <option key={group} value={group} />
        ))}
      </datalist>
      <ul className="flex flex-col divide-y divide-rule border-y border-rule">
        {specs.map((spec, index) => (
          <li
            key={spec.key}
            className="grid grid-cols-2 items-start gap-3 py-3 lg:grid-cols-[12rem_16rem_minmax(0,1fr)_auto]"
          >
            <Field label="Nhóm" error={errors[`${spec.key}.group`]}>
              <Input
                value={spec.group}
                list="spec-groups"
                maxLength={LIMITS.specText}
                onChange={(event) =>
                  edit(spec.key, { group: event.target.value })
                }
              />
            </Field>
            <Field label="Thông số" error={errors[`${spec.key}.label`]}>
              <Input
                value={spec.label}
                maxLength={LIMITS.specText}
                onChange={(event) =>
                  edit(spec.key, { label: event.target.value })
                }
              />
            </Field>
            <Field
              label="Giá trị"
              error={errors[`${spec.key}.value`]}
              className="col-span-2 lg:col-span-1"
            >
              <Input
                value={spec.value}
                maxLength={LIMITS.specText}
                onChange={(event) =>
                  edit(spec.key, { value: event.target.value })
                }
              />
            </Field>
            <div className="col-span-2 flex justify-end lg:col-span-1 lg:pt-6">
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Đưa dòng ${index + 1} lên`}
                disabled={index === 0}
                onClick={() =>
                  change({ specs: moveItem(specs, index, index - 1) })
                }
              >
                <ArrowUp aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Đưa dòng ${index + 1} xuống`}
                disabled={index === specs.length - 1}
                onClick={() =>
                  change({ specs: moveItem(specs, index, index + 1) })
                }
              >
                <ArrowDown aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Xóa dòng ${index + 1}`}
                onClick={() =>
                  change({ specs: specs.filter((row) => row !== spec) })
                }
              >
                <X aria-hidden />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <FieldError role="alert">{errors.specs?.[0]}</FieldError>
      <Button
        variant="secondary"
        className="self-start"
        disabled={specs.length >= LIMITS.specs}
        onClick={() =>
          change({
            specs: [
              ...specs,
              {
                key: newKey(),
                group: specs.at(-1)?.group ?? "Chung",
                label: "",
                value: "",
              },
            ],
          })
        }
      >
        Thêm thông số
      </Button>
    </div>
  );
}
