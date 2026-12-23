"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError } from "@/components/ui/field";
import { Input, type InputProps } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { PRODUCT_LIMITS as LIMITS } from "@/lib/domain/product-rules";
import { slugify } from "@/lib/domain/text";
import {
  MAX_OPTION_GROUPS,
  MAX_VARIANTS,
  missingCombinations,
  suggestSku,
} from "@/lib/domain/variant-matrix";

import {
  blankVariant,
  newKey,
  type OptionDraft,
  type VariantDraft,
} from "./draft";
import type { PanelProps } from "./product-editor";

const optionsOf = (
  options: ReadonlyArray<OptionDraft>,
  values: ReadonlyArray<string>,
): Record<string, string> =>
  Object.fromEntries(
    options.map((option, index) => [option.name.trim(), values[index] ?? ""]),
  );

/** Start that all SKUs share, e.g. "NK-N75". */
function skuStem(variants: ReadonlyArray<VariantDraft>, name: string): string {
  const skus = variants.map((variant) => variant.sku).filter(Boolean);
  const [first = ""] = skus;
  if (first === "") return suggestSku("", [name], slugify);
  const parts = first.split("-");
  while (
    parts.length > 1 &&
    !skus.every((sku) => sku.startsWith(`${parts.join("-")}-`))
  ) {
    parts.pop();
  }
  return parts.join("-");
}

export function VariantsPanel({ draft, change, errors }: PanelProps) {
  const { options, variants } = draft;
  const edit = (key: string, patch: Partial<VariantDraft>) =>
    change({
      variants: variants.map((variant) =>
        variant.key === key ? { ...variant, ...patch } : variant,
      ),
    });
  const remove = (variant: VariantDraft) =>
    change({
      variants: variants.filter((row) => row.key !== variant.key),
      removedVariantIds:
        variant.id === null
          ? draft.removedVariantIds
          : [...draft.removedVariantIds, variant.id],
    });
  const nameOf = (variant: VariantDraft, index: number) =>
    variant.values.filter(Boolean).join(" / ") ||
    variant.sku ||
    `dòng ${index + 1}`;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Options draft={draft} change={change} errors={errors} />

      <section className="flex min-w-0 flex-col gap-3">
        <h2 className="text-base font-semibold">{variants.length} biến thể</h2>
        <FieldError role="alert">{errors.variants?.[0]}</FieldError>
        <Table label="Biến thể">
          <TableHead>
            <TableRow>
              {options.map((option) => (
                <TableHeaderCell key={option.key}>
                  {option.name || "Tùy chọn"}
                </TableHeaderCell>
              ))}
              <TableHeaderCell>SKU</TableHeaderCell>
              <TableHeaderCell>Giá bán</TableHeaderCell>
              <TableHeaderCell>Giá gạch ngang</TableHeaderCell>
              <TableHeaderCell>Tồn kho</TableHeaderCell>
              <TableHeaderCell>Nặng (g)</TableHeaderCell>
              <TableHeaderCell>Ảnh</TableHeaderCell>
              <TableHeaderCell>Đang bán</TableHeaderCell>
              <TableHeaderCell>
                <span className="sr-only">Xóa</span>
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {variants.map((variant, index) => {
              const name = nameOf(variant, index);
              const cell = (
                field: "sku" | "price" | "compareAtPrice" | "weightG" | "stock",
                label: string,
                props: Partial<InputProps> = {},
              ) => (
                <Cell error={errors[`${variant.key}.${field}`]}>
                  {(invalid) => (
                    <Input
                      controlSize="sm"
                      aria-label={`${label} của ${name}`}
                      invalid={invalid}
                      value={variant[field]}
                      onChange={(event) =>
                        edit(variant.key, { [field]: event.target.value })
                      }
                      autoComplete="off"
                      inputMode="numeric"
                      maxLength={15}
                      {...props}
                      className={`font-mono ${props.className ?? "w-28"}`}
                    />
                  )}
                </Cell>
              );
              return (
                <TableRow key={variant.key} className="align-top">
                  {options.map((option, position) => (
                    <TableCell key={option.key}>
                      <Cell
                        error={
                          errors[`${variant.key}.values.${position}`] ??
                          (position === 0
                            ? errors[`${variant.key}.options`]
                            : undefined)
                        }
                      >
                        {(invalid) => (
                          <Input
                            controlSize="sm"
                            aria-label={`${option.name || "Tùy chọn"} của dòng ${index + 1}`}
                            invalid={invalid}
                            value={variant.values[position] ?? ""}
                            maxLength={LIMITS.optionValue}
                            onChange={(event) =>
                              edit(variant.key, {
                                values: variant.values.map((value, at) =>
                                  at === position ? event.target.value : value,
                                ),
                              })
                            }
                            className="w-36"
                          />
                        )}
                      </Cell>
                    </TableCell>
                  ))}
                  <TableCell>
                    {cell("sku", "SKU", {
                      className: "w-44 uppercase",
                      inputMode: "text",
                      maxLength: LIMITS.sku,
                      spellCheck: false,
                    })}
                  </TableCell>
                  <TableCell>{cell("price", "Giá bán")}</TableCell>
                  <TableCell>
                    {cell("compareAtPrice", "Giá gạch ngang")}
                  </TableCell>
                  <TableCell>
                    {variant.id === null ? (
                      cell("stock", "Tồn ban đầu", {
                        className: "w-20",
                        placeholder: "0",
                      })
                    ) : (
                      <Link
                        href={`/admin/inventory?q=${encodeURIComponent(variant.sku)}`}
                        className="inline-flex h-8 items-center font-mono underline underline-offset-4"
                        aria-label={`Tồn ${variant.onHand}, mở trang Kho của ${name}`}
                      >
                        {variant.onHand}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell>
                    {cell("weightG", "Khối lượng", { className: "w-20" })}
                  </TableCell>
                  <TableCell>
                    <Select
                      controlSize="sm"
                      aria-label={`Ảnh của ${name}`}
                      value={
                        draft.images.some(
                          (image) => image.key === variant.imageKey,
                        )
                          ? variant.imageKey
                          : ""
                      }
                      onChange={(event) =>
                        edit(variant.key, { imageKey: event.target.value })
                      }
                      options={[
                        { value: "", label: "Ảnh đại diện" },
                        ...draft.images.map((image, position) => ({
                          value: image.key,
                          label: `Ảnh ${position + 1}${image.alt ? `: ${image.alt}` : ""}`,
                        })),
                      ]}
                      className="w-36"
                    />
                  </TableCell>
                  <TableCell>
                    <Checkbox
                      label={<span className="sr-only">Đang bán {name}</span>}
                      checked={variant.isActive}
                      onChange={(event) =>
                        edit(variant.key, { isActive: event.target.checked })
                      }
                      className="h-8 items-center"
                    />
                  </TableCell>
                  <TableCell>
                    {variant.removable && variants.length > 1 ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={`Xóa biến thể ${name}`}
                        onClick={() => remove(variant)}
                      >
                        <X aria-hidden />
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="text-xs text-ink-2">
          Biến thể đã có người mua hoặc đang trong flash sale thì không xóa
          được, chỉ ngừng bán. Tồn kho của biến thể cũ chỉnh ở trang Kho.
        </p>
        <Button
          variant="secondary"
          className="self-start"
          disabled={variants.length >= MAX_VARIANTS || options.length === 0}
          onClick={() =>
            change({
              variants: [...variants, blankVariant(newKey(), options.length)],
            })
          }
        >
          Thêm một biến thể
        </Button>
      </section>
    </div>
  );
}

/** A table cell with its error below the input. */
function Cell({
  error,
  children,
}: {
  error: string[] | undefined;
  children: (invalid: boolean) => ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      {children(Boolean(error))}
      {error ? (
        <p className="max-w-40 text-xs leading-4 whitespace-normal text-danger-text">
          {error[0]}
        </p>
      ) : null}
    </div>
  );
}

/** Option names, and the generator: 3 switches x 2 colours = 6 variants. */
function Options({ draft, change, errors }: PanelProps) {
  const { options, variants } = draft;
  const [stem, setStem] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [weight, setWeight] = useState("");
  const [stock, setStock] = useState("");
  const base = stem ?? skuStem(variants, draft.name);

  const edit = (key: string, patch: Partial<OptionDraft>) =>
    change({
      options: options.map((option) =>
        option.key === key ? { ...option, ...patch } : option,
      ),
    });
  // Rows that are new and still without values make way for real ones.
  const kept = variants.filter(
    (variant) => variant.id !== null || variant.values.some(Boolean),
  );
  const missing = missingCombinations(
    options.map((option) => ({
      name: option.name,
      values: option.values.split(","),
    })),
    kept.map((variant) => ({ options: optionsOf(options, variant.values) })),
  );
  const tooMany = kept.length + missing.length > MAX_VARIANTS;

  const generate = () => {
    const [sample] = variants;
    const taken = new Set(kept.map((variant) => variant.sku.toUpperCase()));
    change({
      variants: [
        ...kept,
        ...missing.map(({ options: chosen }) => {
          const values = options.map(
            (option) => chosen[option.name.trim()] ?? "",
          );
          const wanted = suggestSku(base.trim(), values, slugify);
          let sku = wanted;
          for (let copy = 2; taken.has(sku); copy += 1) {
            sku = `${wanted}-${copy}`;
          }
          taken.add(sku);
          return {
            ...blankVariant(newKey(), options.length),
            values,
            sku,
            price: price || (sample?.price ?? ""),
            weightG: weight || (sample?.weightG ?? ""),
            stock,
          };
        }),
      ],
    });
  };

  return (
    <section className="flex flex-col gap-4 border border-rule p-4">
      <div>
        <h2 className="text-base font-semibold">Tùy chọn</h2>
        <p className="text-sm text-ink-2">
          Ví dụ Switch có 3 giá trị và Màu có 2 giá trị thì tạo ra 6 biến thể.
          Sản phẩm chỉ có một loại thì không cần tùy chọn.
        </p>
      </div>
      {options.map((option, index) => (
        <div
          key={option.key}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto]"
        >
          <Field label={`Tên tùy chọn ${index + 1}`} error={errors[option.key]}>
            <Input
              value={option.name}
              maxLength={LIMITS.optionName}
              placeholder={index === 0 ? "Switch" : "Màu"}
              onChange={(event) =>
                edit(option.key, { name: event.target.value })
              }
            />
          </Field>
          <Field
            label="Các giá trị"
            hint="Cách nhau bằng dấu phẩy."
            className="col-span-2 sm:col-span-1"
          >
            <Input
              value={option.values}
              placeholder={
                index === 0 ? "Gateron Yellow, Gateron Brown" : "Trắng, Đen"
              }
              onChange={(event) =>
                edit(option.key, { values: event.target.value })
              }
            />
          </Field>
          <Button
            variant="ghost"
            size="icon"
            className="col-start-2 row-start-1 mt-6.5 sm:col-start-3"
            aria-label={`Bỏ tùy chọn ${option.name || index + 1}`}
            onClick={() =>
              change({
                options: options.filter((row) => row.key !== option.key),
                variants: variants.map((variant) => ({
                  ...variant,
                  values: variant.values.filter((_, at) => at !== index),
                })),
              })
            }
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
      <FieldError role="alert">{errors.options?.[0]}</FieldError>
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        disabled={options.length >= MAX_OPTION_GROUPS}
        onClick={() =>
          change({
            options: [...options, { key: newKey(), name: "", values: "" }],
            variants: variants.map((variant) => ({
              ...variant,
              values: [...variant.values, ""],
            })),
          })
        }
      >
        Thêm tùy chọn
      </Button>

      {options.length > 0 ? (
        <div className="flex flex-col gap-3 border-t border-rule pt-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Field label="Đầu mã SKU">
              <Input
                value={base}
                maxLength={40}
                onChange={(event) => setStem(event.target.value)}
                className="font-mono uppercase"
                autoComplete="off"
              />
            </Field>
            <Field label="Giá bán biến thể mới">
              <Input
                value={price}
                inputMode="numeric"
                maxLength={15}
                placeholder={variants[0]?.price}
                onChange={(event) => setPrice(event.target.value)}
                className="font-mono"
              />
            </Field>
            <Field label="Khối lượng (g)">
              <Input
                value={weight}
                inputMode="numeric"
                maxLength={15}
                placeholder={variants[0]?.weightG}
                onChange={(event) => setWeight(event.target.value)}
                className="font-mono"
              />
            </Field>
            <Field label="Tồn ban đầu">
              <Input
                value={stock}
                inputMode="numeric"
                maxLength={15}
                placeholder="0"
                onChange={(event) => setStock(event.target.value)}
                className="font-mono"
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              disabled={missing.length === 0 || tooMany}
              onClick={generate}
            >
              Tạo {missing.length} biến thể còn thiếu
            </Button>
            <p className="text-xs text-ink-2" aria-live="polite">
              {tooMany
                ? `Tối đa ${MAX_VARIANTS} biến thể mỗi sản phẩm.`
                : "Biến thể đã có được giữ nguyên."}
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
