"use client";

import { useLayoutEffect, useRef, type ComponentProps } from "react";

import { cn } from "@/lib/cn";

import { EASE_TRAVEL, motionAllowed } from "./motion";

type Places = {
  width: number;
  /** Corner of each cell inside the list, by its `data-cell`. */
  cells: Map<string, { left: number; top: number }>;
};

/**
 * A list whose cells move to their new places when it gets another order or
 * other filters. Every child needs a `data-cell`.
 *
 * Only what is seen moves: a cell that was, and is, in the window travels
 * there. One that comes from further away would cross the window as a blur,
 * so it fades in at its place instead.
 */
export function MovingList({ className, ...props }: ComponentProps<"ul">) {
  const ref = useRef<HTMLUListElement>(null);
  const last = useRef<Places | null>(null);

  // After every render: the children may have come from the server in between.
  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    const cells = Array.from(list.children).filter(
      (cell): cell is HTMLElement => cell instanceof HTMLElement,
    );
    const now: Places = {
      width: list.offsetWidth,
      cells: new Map(
        cells.map((cell) => [
          cell.dataset.cell ?? "",
          { left: cell.offsetLeft, top: cell.offsetTop },
        ]),
      ),
    };
    const before = last.current;
    last.current = now;
    const same =
      before &&
      [...before.cells.keys()].join() === [...now.cells.keys()].join();
    // Another width means other columns: the old places say nothing any more.
    if (!before || same || before.width !== now.width) return;
    if (!motionAllowed()) return;

    const top = list.getBoundingClientRect().top;
    const seen = (cellTop: number, height: number) =>
      top + cellTop + height > 0 && top + cellTop < window.innerHeight;

    for (const cell of cells) {
      const key = cell.dataset.cell ?? "";
      const to = now.cells.get(key);
      const from = before.cells.get(key);
      const height = cell.offsetHeight;
      if (!to || !seen(to.top, height)) continue;
      if (from && seen(from.top, height)) {
        const x = from.left - to.left;
        const y = from.top - to.top;
        if (x === 0 && y === 0) continue;
        cell.animate([{ translate: `${x}px ${y}px` }, { translate: "0 0" }], {
          duration: 340,
          easing: EASE_TRAVEL,
        });
      } else {
        cell.animate([{ opacity: 0, translate: "0 20px" }, {}], {
          duration: 260,
          easing: EASE_TRAVEL,
        });
      }
    }
  });

  return <ul ref={ref} className={cn("relative", className)} {...props} />;
}
