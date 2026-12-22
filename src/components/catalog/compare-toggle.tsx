"use client";

import { Check, Scale } from "lucide-react";

import { buttonClasses, type ButtonSize } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { MAX_COMPARE } from "@/lib/domain/compare";
import { COMPARE_KEY, toggleLimited } from "@/lib/ui/stored-list";

import { readStoredIds, useStoredIds, writeStoredIds } from "./use-stored-list";

/** Adds a product to the comparison (max 3, kept in localStorage). */
export function CompareToggle({
  productId,
  productName,
  size = "sm",
  variant = "ghost",
  className,
}: {
  productId: number;
  productName: string;
  size?: ButtonSize;
  variant?: "ghost" | "secondary";
  className?: string;
}) {
  const { toast } = useToast();
  const selected = useStoredIds(COMPARE_KEY, MAX_COMPARE).includes(productId);

  const toggle = () => {
    const { ids, outcome } = toggleLimited(
      readStoredIds(COMPARE_KEY, MAX_COMPARE),
      productId,
      MAX_COMPARE,
    );
    if (outcome === "full") {
      toast({
        tone: "error",
        title: `Chỉ so sánh được ${MAX_COMPARE} sản phẩm một lần`,
        description: "Bỏ bớt một sản phẩm rồi thêm lại.",
      });
      return;
    }
    writeStoredIds(COMPARE_KEY, ids);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={selected}
      className={buttonClasses({ variant, size, className })}
    >
      {selected ? <Check aria-hidden /> : <Scale aria-hidden />}
      {selected ? "Đang so sánh" : "So sánh"}
      <span className="sr-only"> {productName}</span>
    </button>
  );
}
