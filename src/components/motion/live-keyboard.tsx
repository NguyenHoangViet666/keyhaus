"use client";

import { useEffect, useRef, type PointerEvent } from "react";

import { useHydrated } from "@/components/theme/use-hydrated";
import {
  BANNER_HEIGHT,
  BANNER_KEYBOARD,
  BANNER_PAPER,
  BANNER_RULE,
  BANNER_WIDTH,
  capFace,
  KEY_CODES_75,
  keyboardArt,
  round,
  shade,
  SIGNAL,
  type KeyboardColors,
} from "@/lib/ui/keyboard-art";

import { motionAllowed } from "./motion";

/** Grey F75 Pro, the colours of `banner-hero-f75-pro.svg`. */
const COLORS: KeyboardColors = {
  case: "#8E9096",
  keycap: "#D2D3D6",
  mod: "#6F7177",
};

const { layout, x, y, width, pictureWidth, pictureHeight } = BANNER_KEYBOARD;
const art = keyboardArt(layout, COLORS, pictureWidth, pictureHeight);

/** The ripple crosses the board, then the board types the name of the shop. */
const RIPPLE_STEP_MS = 34;
const TYPED = ["KeyK", "KeyE", "KeyY", "KeyH", "KeyA", "KeyU", "KeyS"];
const TYPING_STARTS_MS = 1300;
const TYPING_STEP_MS = 140;
const HOLD_MS = 90;

/**
 * The keyboard of the home page banner, alive: its keys go down with the keys
 * of the visitor's own keyboard, and under the pointer or a finger.
 *
 * It is laid over the banner photo once the page runs. The photo stays what
 * the server sends, so nothing here delays it, and it is all there is without
 * JavaScript. Purely decorative: key presses are only looked at, never kept
 * or stopped.
 */
export function LiveKeyboard() {
  return useHydrated() ? <Keyboard /> : null;
}

function Keyboard() {
  const ref = useRef<SVGSVGElement>(null);
  const hovered = useRef<Element | null>(null);

  useEffect(() => {
    const board = ref.current;
    if (!board || !motionAllowed()) return;

    const byCode = new Map<string, Element>();
    for (const key of board.querySelectorAll("[data-code]")) {
      byCode.set(key.getAttribute("data-code") ?? "", key);
    }
    const timers: number[] = [];
    const later = (ms: number, run: () => void) =>
      timers.push(window.setTimeout(run, ms));

    TYPED.forEach((code, index) => {
      const at = TYPING_STARTS_MS + index * TYPING_STEP_MS;
      later(at, () => press(byCode.get(code)));
      later(at + HOLD_MS, () => release(byCode.get(code)));
    });

    const onKeyDown = (event: KeyboardEvent) => {
      timers.splice(0).forEach((timer) => window.clearTimeout(timer));
      press(byCode.get(event.code));
    };
    const onKeyUp = (event: KeyboardEvent) => release(byCode.get(event.code));
    // No "key up" reaches a window that lost the focus.
    const releaseAll = () => byCode.forEach(release);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseAll);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      releaseAll();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseAll);
    };
  }, []);

  const onPointer = (event: PointerEvent) => {
    const key =
      event.type === "pointerleave"
        ? null
        : (event.target as Element).closest("[data-key]");
    if (key === hovered.current) return;
    release(hovered.current);
    hovered.current = key;
    if (key && motionAllowed()) press(key);
  };

  return (
    <svg
      ref={ref}
      aria-hidden
      // The same crop as `object-cover object-right` on the photo below it.
      viewBox={`0 0 ${BANNER_WIDTH} ${BANNER_HEIGHT}`}
      preserveAspectRatio="xMaxYMid slice"
      className="absolute inset-0 size-full"
      onPointerOver={onPointer}
      onPointerDown={onPointer}
      onPointerLeave={onPointer}
    >
      <rect width={BANNER_WIDTH} height={BANNER_HEIGHT} fill={BANNER_PAPER} />
      <rect
        y={BANNER_HEIGHT - BANNER_RULE}
        width={BANNER_WIDTH}
        height={BANNER_RULE}
        fill={SIGNAL}
      />
      <svg
        x={x}
        y={y}
        width={width}
        height={(width * pictureHeight) / pictureWidth}
        viewBox={`0 0 ${pictureWidth} ${pictureHeight}`}
      >
        {art.case.map((part) => (
          <rect
            key={part.fill}
            x={round(part.x)}
            y={round(part.y)}
            width={round(part.w)}
            height={round(part.h)}
            rx={round(part.r)}
            fill={part.fill}
          />
        ))}
        {art.keys.map((key, index) => {
          if (key.role === "knob") {
            const r = Math.min(key.w, key.h) * 0.46;
            const centre = {
              cx: round(key.x + key.w / 2),
              cy: round(key.y + key.h / 2),
            };
            return (
              <g key={index}>
                <circle
                  {...centre}
                  r={round(r)}
                  fill={shade(COLORS.case, 0.6)}
                />
                <circle
                  {...centre}
                  r={round(r * 0.82)}
                  fill={shade(COLORS.case, 0.9)}
                />
              </g>
            );
          }
          const face = capFace(key);
          return (
            <g key={index} data-key="" data-code={KEY_CODES_75[index] ?? ""}>
              <rect
                x={round(key.x)}
                y={round(key.y)}
                width={round(key.w)}
                height={round(key.h)}
                rx={round(Math.min(key.w, key.h) * 0.12)}
                fill={shade(key.color, 0.78)}
              />
              <rect
                x={round(face.x)}
                y={round(face.y)}
                width={round(face.w)}
                height={round(face.h)}
                rx={round(face.r)}
                className="live-key"
                style={{
                  fill: key.color,
                  animationDelay: `${Math.round((key.x / 65 + key.y / 130) * RIPPLE_STEP_MS)}ms`,
                }}
              />
            </g>
          );
        })}
      </svg>
    </svg>
  );
}

function press(key: Element | null | undefined) {
  key?.setAttribute("data-down", "");
}

function release(key: Element | null | undefined) {
  key?.removeAttribute("data-down");
}
