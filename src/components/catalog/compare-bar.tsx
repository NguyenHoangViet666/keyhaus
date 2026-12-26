"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { Button, buttonClasses } from "@/components/ui/button";
import { MAX_COMPARE } from "@/lib/domain/compare";
import { COMPARE_KEY } from "@/lib/ui/stored-list";

import { useStoredIds, writeStoredIds } from "./use-stored-list";

/** Bar at the bottom of the shop while products wait to be compared. */
export function CompareBar() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}

function Bar() {
  const pathname = usePathname();
  const ids = useStoredIds(COMPARE_KEY, MAX_COMPARE);
  const hidden = ids.length === 0 || pathname === "/compare";

  return (
    <>
      {/* Keeps the end of the footer reachable above the fixed bar. */}
      {hidden ? null : (
        <div aria-hidden className="h-14 shrink-0 print:hidden" />
      )}
      <section
        aria-label="So sánh sản phẩm"
        data-bottom-bar={hidden ? undefined : ""}
        className={
          hidden
            ? "sr-only"
            : "fixed inset-x-0 bottom-0 z-20 animate-bar-in border-t border-ink bg-paper print:hidden"
        }
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 lg:px-6">
          <p aria-live="polite" className="mr-auto text-sm">
            {hidden ? null : (
              <>
                So sánh{" "}
                <span className="font-mono font-semibold tabular">
                  {ids.length}/{MAX_COMPARE}
                </span>
                <span className="hidden sm:inline"> sản phẩm</span>
              </>
            )}
          </p>
          {hidden ? null : (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => writeStoredIds(COMPARE_KEY, [])}
              >
                Bỏ hết
              </Button>
              <Link
                href={`/compare?ids=${ids.join(",")}`}
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                Xem bảng so sánh
              </Link>
            </>
          )}
        </div>
      </section>
    </>
  );
}
