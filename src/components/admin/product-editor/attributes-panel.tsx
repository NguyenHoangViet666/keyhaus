"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, Fieldset } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  PRODUCT_ATTRIBUTE_KEYS,
  PRODUCT_ATTRIBUTE_LABELS,
  type ProductAttributeKey,
} from "@/lib/domain/enums";
import { PRODUCT_LIMITS as LIMITS } from "@/lib/domain/product-rules";
import { normalize } from "@/lib/domain/text";

import type { PanelProps } from "./product-editor";

/**
 * Filter attributes. Values other products use are offered first: "Nhôm" and
 * "nhom" side by side would split the filter of the shop.
 */
export function AttributesPanel({
  draft,
  change,
  errors,
  known,
}: PanelProps & {
  known: Readonly<Record<ProductAttributeKey, ReadonlyArray<string>>>;
}) {
  const { attributes } = draft;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-2">
        Khách lọc sản phẩm theo các giá trị này. Bỏ trống những gì không áp
        dụng.
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {PRODUCT_ATTRIBUTE_KEYS.map((key) => {
          const own = attributes
            .filter((attribute) => attribute.key === key)
            .map((attribute) => attribute.value);
          return (
            <AttributeBox
              key={key}
              label={PRODUCT_ATTRIBUTE_LABELS[key]}
              choices={[...new Set([...known[key], ...own])]}
              chosen={own}
              onChange={(values) =>
                change({
                  attributes: [
                    ...attributes.filter((attribute) => attribute.key !== key),
                    ...values.map((value) => ({ key, value })),
                  ],
                })
              }
            />
          );
        })}
      </div>
      <FieldError role="alert">{errors.attributes?.[0]}</FieldError>
    </div>
  );
}

function AttributeBox({
  label,
  choices,
  chosen,
  onChange,
}: {
  label: string;
  choices: ReadonlyArray<string>;
  chosen: ReadonlyArray<string>;
  onChange: (values: string[]) => void;
}) {
  const [text, setText] = useState("");
  const full = chosen.length >= LIMITS.attributeValues;

  const add = () => {
    const typed = text.trim().replace(/\s+/g, " ");
    if (typed === "") return;
    const existing = choices.find(
      (choice) => normalize(choice) === normalize(typed),
    );
    const value = existing ?? typed;
    if (!chosen.includes(value)) onChange([...chosen, value]);
    setText("");
  };

  return (
    <Fieldset legend={label} className="border border-rule p-4">
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {choices.map((choice) => (
          <Checkbox
            key={choice}
            label={choice}
            checked={chosen.includes(choice)}
            disabled={full && !chosen.includes(choice)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...chosen, choice]
                  : chosen.filter((value) => value !== choice),
              )
            }
          />
        ))}
      </div>
      <div className="mt-2 flex items-end gap-2">
        <Field label="Giá trị khác" className="flex-1">
          <Input
            controlSize="sm"
            value={text}
            maxLength={LIMITS.attributeValue}
            disabled={full}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              // Enter adds the value instead of saving the product.
              event.preventDefault();
              add();
            }}
          />
        </Field>
        <Button
          variant="secondary"
          size="sm"
          disabled={full || text.trim() === ""}
          aria-label={`Thêm giá trị cho ${label}`}
          onClick={add}
        >
          Thêm
        </Button>
      </div>
    </Fieldset>
  );
}
