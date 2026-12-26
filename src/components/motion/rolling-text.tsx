"use client";

import { useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/cn";
import { rollingCells, rollingDirection } from "@/lib/ui/rolling";

import { EASE_TRAVEL, motionAllowed } from "./motion";

/**
 * A number whose digits roll over when it changes, like an odometer.
 *
 * The element holds the plain text at all times: that is what is read out,
 * copied and searched. The rolling digits are drawn over it for a moment.
 */
export function RollingText({
  children: text,
  duration = 380,
  className,
}: {
  children: string;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(text);

  useLayoutEffect(() => {
    const from = shown.current;
    shown.current = text;
    const element = ref.current;
    if (!element || from === text || !motionAllowed()) return;
    return roll(element, from, text, duration);
  }, [text, duration]);

  return (
    <span
      ref={ref}
      className={cn("relative inline-block whitespace-pre", className)}
    >
      {text}
    </span>
  );
}

/**
 * One character, drawn by CSS: the text of the page stays the plain number
 * for everything that reads it, also while the digits roll.
 */
function digit(char: string): HTMLElement {
  const element = document.createElement("span");
  element.dataset.char = char;
  element.className = "inline-block before:content-[attr(data-char)]";
  return element;
}

function roll(
  element: HTMLElement,
  from: string,
  to: string,
  duration: number,
): () => void {
  const sheet = document.createElement("span");
  sheet.setAttribute("aria-hidden", "true");
  sheet.className =
    "pointer-events-none absolute inset-y-0 right-0 flex whitespace-pre select-none";
  // The text underneath keeps its place but shows no ink.
  sheet.style.setProperty("-webkit-text-fill-color", "currentcolor");

  const up = rollingDirection(from, to) === "up";
  const cells = rollingCells(from, to);
  const animations: Animation[] = [];
  cells.forEach((cell, index) => {
    if (cell.from === cell.to) {
      sheet.append(digit(cell.to));
      return;
    }
    const box = document.createElement("span");
    box.className = "relative inline-block overflow-clip";
    // Keeps the width of the old digit where the number got shorter.
    const next = digit(cell.to || cell.from);
    if (cell.to === "") next.style.visibility = "hidden";
    const last = digit(cell.from);
    last.classList.add("absolute", "inset-0");
    box.append(next, last);
    sheet.append(box);
    // The last digit starts, the others follow from right to left.
    const timing: KeyframeAnimationOptions = {
      duration,
      delay: (cells.length - 1 - index) * 18,
      easing: EASE_TRAVEL,
      fill: "both",
    };
    const away = up ? "100%" : "-100%";
    const gone = up ? "-100%" : "100%";
    animations.push(
      next.animate([{ translate: `0 ${away}` }, { translate: "0 0" }], timing),
      last.animate([{ translate: "0 0" }, { translate: `0 ${gone}` }], timing),
    );
  });

  element.style.setProperty("-webkit-text-fill-color", "transparent");
  element.append(sheet);
  let done = false;
  const clear = () => {
    if (done) return;
    done = true;
    for (const animation of animations) animation.cancel();
    sheet.remove();
    element.style.removeProperty("-webkit-text-fill-color");
  };
  void Promise.allSettled(animations.map(({ finished }) => finished)).then(
    clear,
  );
  return clear;
}
