"use client";

import { Star } from "lucide-react";
import { useId, useState } from "react";

import { cn } from "@/lib/cn";

import { FieldError } from "./field";

const LABELS = ["Rất tệ", "Tệ", "Tạm được", "Tốt", "Rất tốt"] as const;

export type RatingInputProps = {
  name: string;
  defaultValue?: number;
  required?: boolean;
  legend?: string;
  /** Error text (string or zod fieldErrors array). */
  error?: string | ReadonlyArray<string> | null;
  className?: string;
};

/**
 * 1–5 star picker for the review form, built on native radios so arrow keys
 * and form submission work without extra code.
 */
export function RatingInput({
  name,
  defaultValue = 0,
  required = false,
  legend = "Chấm điểm",
  error,
  className,
}: RatingInputProps) {
  const id = useId();
  const [value, setValue] = useState(defaultValue);
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const errorText = typeof error === "string" ? error : error?.[0];
  const errorId = errorText ? `${id}-error` : undefined;

  return (
    <fieldset
      aria-describedby={errorId}
      data-invalid={errorText ? "" : undefined}
      className={cn("flex flex-col gap-1.5", className)}
    >
      <legend className="mb-1 text-sm leading-5 font-medium">{legend}</legend>
      <div className="flex items-center gap-3">
        <div className="flex" onMouseLeave={() => setHover(0)}>
          {LABELS.map((text, index) => {
            const score = index + 1;
            const inputId = `${id}-${score}`;
            return (
              <span key={score} className="relative">
                <input
                  type="radio"
                  id={inputId}
                  name={name}
                  value={score}
                  required={required}
                  checked={value === score}
                  onChange={() => setValue(score)}
                  onMouseEnter={() => setHover(score)}
                  className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-xs"
                />
                <label
                  htmlFor={inputId}
                  className="pointer-events-none flex size-9 items-center justify-center"
                >
                  <Star
                    aria-hidden
                    strokeWidth={1.5}
                    className={cn(
                      "size-6 transition-colors duration-150",
                      score <= shown
                        ? "fill-current text-ink"
                        : "text-rule-strong",
                    )}
                  />
                  <span className="sr-only">
                    {score} sao, {text}
                  </span>
                </label>
              </span>
            );
          })}
        </div>
        <span aria-hidden className="text-sm text-ink-2">
          {shown ? LABELS[shown - 1] : "Chưa chọn"}
        </span>
      </div>
      <FieldError id={errorId}>{errorText}</FieldError>
    </fieldset>
  );
}
