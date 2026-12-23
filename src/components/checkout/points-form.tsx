"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { CheckoutPoints } from "@/lib/data/checkout-types";
import { formatVnd } from "@/lib/domain/money";
import {
  formatPoints,
  MIN_POINTS_TO_USE,
  POINTS_STEP,
  pointsToVnd,
} from "@/lib/domain/points";

/** Reward points for this order (PLAN 6.4): a number, or all that fit. */
export function PointsForm({
  points,
  pending,
  onUse,
}: {
  points: CheckoutPoints;
  pending: boolean;
  onUse: (points: number) => void;
}) {
  const { balance, max, used, problem } = points;
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (used > 0) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm leading-6">
            Dùng{" "}
            <span className="font-mono font-semibold tabular">
              {formatPoints(used)}
            </span>
          </p>
          <Button
            size="sm"
            variant="ghost"
            className="-mr-3"
            disabled={pending}
            onClick={() => onUse(0)}
          >
            Bỏ điểm
          </Button>
        </div>
        <p
          role="status"
          className={
            problem
              ? "text-sm leading-5 text-danger-text"
              : "text-sm leading-5 text-ok-text"
          }
        >
          {problem ?? `Giảm ${formatVnd(pointsToVnd(used))}`}
        </p>
      </div>
    );
  }

  if (max === 0) {
    return (
      <p className="text-sm leading-5 text-ink-2">
        Bạn có {formatPoints(balance)}.{" "}
        {balance < MIN_POINTS_TO_USE
          ? `Dùng được từ ${formatPoints(MIN_POINTS_TO_USE)}.`
          : "Đơn này chưa đủ giá trị để dùng điểm."}
      </p>
    );
  }

  const submit = () => {
    const wanted = Number(typed);
    if (!Number.isSafeInteger(wanted) || wanted <= 0) {
      setError("Nhập số điểm muốn dùng");
      return;
    }
    setError(null);
    onUse(wanted);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-2"
    >
      <Field
        label="Dùng điểm"
        error={error ?? problem}
        hint={`Bạn có ${formatPoints(balance)}. 1 điểm = ${formatVnd(pointsToVnd(1))}, dùng theo bội số ${POINTS_STEP}.`}
      >
        <div className="flex gap-2">
          <Input
            name="points"
            type="number"
            inputMode="numeric"
            min={MIN_POINTS_TO_USE}
            max={max}
            step={POINTS_STEP}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            className="min-w-0 font-mono"
          />
          <Button type="submit" variant="secondary" disabled={pending}>
            Dùng
          </Button>
        </div>
      </Field>
      <Button
        size="sm"
        variant="ghost"
        className="-ml-3 self-start"
        disabled={pending}
        onClick={() => {
          setError(null);
          onUse(max);
        }}
      >
        Dùng tối đa {formatPoints(max)}
      </Button>
    </form>
  );
}
