/**
 * Top view of a keyboard as plain numbers. The seed draws the product pictures
 * from it (scripts/seed/svg.ts) and the home page draws the banner keyboard
 * that answers to typing (components/motion/live-keyboard.tsx): one drawing,
 * so the live one covers the picture exactly.
 */

export const SIGNAL = "#FF5A1F";

/** One decimal, as written into the SVG. */
export const round = (value: number) => {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? "0" : String(rounded);
};

/** Darken (factor < 1) or lighten (factor > 1) a #RRGGBB colour. */
export function shade(hex: string, factor: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const c = (value >> shift) & 0xff;
    const next =
      factor < 1 ? c * factor : c + (255 - c) * Math.min(factor - 1, 1);
    return Math.max(0, Math.min(255, Math.round(next)));
  };
  const out = (channel(16) << 16) | (channel(8) << 8) | channel(0);
  return `#${out.toString(16).padStart(6, "0").toUpperCase()}`;
}

export type KeyboardLayout = "60%" | "65%" | "75%" | "TKL" | "Full";

export type KeyboardColors = {
  /** Case colour. */
  case: string;
  /** Alpha keycaps. */
  keycap: string;
  /** Modifier keycaps. */
  mod: string;
};

export type KeyRole = "alpha" | "mod" | "accent" | "knob";
type Key = { x: number; y: number; w: number; h: number; role: KeyRole };

/**
 * Row tokens: `1.25` alpha key of that width, `m1.5` modifier, `a1` accent
 * (Esc), `t1` tall (2u high) modifier, `k1` rotary knob, `g0.5` gap.
 */
function row(y: number, x0: number, tokens: Array<number | string>): Key[] {
  const keys: Key[] = [];
  let x = x0;
  for (const token of tokens) {
    if (typeof token === "number") {
      keys.push({ x, y, w: token, h: 1, role: "alpha" });
      x += token;
      continue;
    }
    const kind = token[0];
    const width = Number(token.slice(1));
    if (kind === "g") {
      x += width;
      continue;
    }
    const role: KeyRole =
      kind === "a" ? "accent" : kind === "k" ? "knob" : "mod";
    keys.push({ x, y, w: width, h: kind === "t" ? 2 : 1, role });
    x += width;
  }
  return keys;
}

const ones = (count: number, token: number | string = 1) =>
  Array.from({ length: count }, () => token);

const ROWS_60: Array<Array<number | string>> = [
  ["a1", ...ones(12), "m2"],
  ["m1.5", ...ones(12), "m1.5"],
  ["m1.75", ...ones(11), "m2.25"],
  ["m2.25", ...ones(10), "m2.75"],
  ["m1.25", "m1.25", "m1.25", 6.25, "m1.25", "m1.25", "m1.25", "m1.25"],
];

const ROWS_65: Array<Array<number | string>> = [
  ["a1", ...ones(12), "m2", "m1"],
  ["m1.5", ...ones(12), "m1.5", "m1"],
  ["m1.75", ...ones(11), "m2.25", "m1"],
  ["m2.25", ...ones(10), "m1.75", 1, "m1"],
  ["m1.25", "m1.25", "m1.25", 6.25, "m1", "m1", "m1", 1, 1, 1],
];

function keyboardKeys(layout: KeyboardLayout): {
  keys: Key[];
  width: number;
  height: number;
} {
  switch (layout) {
    case "60%":
      return {
        keys: ROWS_60.flatMap((tokens, i) => row(i, 0, tokens)),
        width: 15,
        height: 5,
      };
    case "65%":
      return {
        keys: ROWS_65.flatMap((tokens, i) => row(i, 0, tokens)),
        width: 16,
        height: 5,
      };
    case "75%": {
      const fRow = row(0, 0, [
        "a1",
        "g0.5",
        ...ones(12, "m1"),
        "g0.5",
        "m1",
        "k1",
      ]);
      const rows65 = ROWS_65.map((tokens, i) =>
        i === 0 ? ["m1", ...tokens.slice(1)] : tokens,
      );
      return {
        keys: [
          ...fRow,
          ...rows65.flatMap((tokens, i) => row(i + 1.25, 0, tokens)),
        ],
        width: 16,
        height: 6.25,
      };
    }
    case "TKL":
    case "Full": {
      const fRow = row(0, 0, [
        "a1",
        "g1",
        ...ones(4, "m1"),
        "g0.5",
        ...ones(4),
        "g0.5",
        ...ones(4, "m1"),
        "g0.25",
        ...ones(3, "m1"),
      ]);
      const main = ROWS_60.map((tokens, i) =>
        row(i + 1.25, 0, i === 0 ? ["m1", ...tokens.slice(1)] : tokens),
      ).flat();
      const nav = [
        row(1.25, 15.25, ["m1", "m1", "m1"]),
        row(2.25, 15.25, ["m1", "m1", "m1"]),
        row(4.25, 15.25, ["g1", 1]),
        row(5.25, 15.25, [1, 1, 1]),
      ].flat();
      const keys = [...fRow, ...main, ...nav];
      if (layout === "TKL") return { keys, width: 18.25, height: 6.25 };
      const numpad = [
        row(1.25, 18.5, ["m1", "m1", "m1", "m1"]),
        row(2.25, 18.5, [1, 1, 1, "t1"]),
        row(3.25, 18.5, [1, 1, 1]),
        row(4.25, 18.5, [1, 1, 1, "t1"]),
        row(5.25, 18.5, [2, 1]),
      ].flat();
      return { keys: [...keys, ...numpad], width: 22.5, height: 6.25 };
    }
  }
}

/** Where a key sits in the drawing. */
export type Box = { x: number; y: number; w: number; h: number };
type RoundedBox = Box & { r: number };

export type KeyArt = Box & { role: KeyRole; color: string };

export type KeyboardArt = {
  /** Case shadow, case and plate, from back to front. */
  case: Array<RoundedBox & { fill: string }>;
  keys: KeyArt[];
};

/** A keyboard centred in a picture of `width` x `height`. */
export function keyboardArt(
  layout: KeyboardLayout,
  colors: KeyboardColors,
  width: number,
  height: number,
): KeyboardArt {
  const board = keyboardKeys(layout);
  const pad = 0.45;
  const unit = Math.min(
    (width - 160) / (board.width + pad * 2),
    (height - 300) / (board.height + pad * 2),
  );
  const w = (board.width + pad * 2) * unit;
  const h = (board.height + pad * 2) * unit;
  const x = (width - w) / 2;
  const y = (height - h) / 2;
  const gap = unit * 0.05;
  const r = unit * 0.35;
  return {
    case: [
      { x, y: y + unit * 0.18, w, h, r, fill: shade(colors.case, 0.7) },
      { x, y, w, h, r, fill: colors.case },
      {
        x: x + pad * unit * 0.55,
        y: y + pad * unit * 0.55,
        w: w - pad * unit * 1.1,
        h: h - pad * unit * 1.1,
        r: unit * 0.2,
        fill: shade(colors.case, 0.82),
      },
    ],
    keys: board.keys.map((key) => ({
      x: x + (key.x + pad) * unit + gap,
      y: y + (key.y + pad) * unit + gap,
      w: key.w * unit - gap * 2,
      h: key.h * unit - gap * 2,
      role: key.role,
      color:
        key.role === "accent"
          ? SIGNAL
          : key.role === "mod"
            ? colors.mod
            : colors.keycap,
    })),
  };
}

/** The part of a keycap a finger touches; the rest is its side. */
export const capFace = ({ x, y, w, h }: Box): RoundedBox => ({
  x: x + w * 0.08,
  y: y + h * 0.05,
  w: w - w * 0.16,
  h: h - h * 0.2,
  r: Math.min(w, h) * 0.1,
});

// ---------------------------------------------------------------------------
// The home page banner

export const BANNER_WIDTH = 1600;
export const BANNER_HEIGHT = 640;
export const BANNER_PAPER = "#E9E5DA";
/** Height of the orange rule along the bottom. */
export const BANNER_RULE = 16;

/** The keyboard picture inside the banner; it is 1200 x 900 before scaling. */
export const BANNER_KEYBOARD = {
  layout: "75%",
  x: 620,
  y: 20,
  width: 980,
  pictureWidth: 1200,
  pictureHeight: 900,
} as const;

/**
 * `KeyboardEvent.code` of every key of the 75% layout, in drawing order. The
 * knob has none, and nor does Fn: browsers never hear about it.
 */
export const KEY_CODES_75: ReadonlyArray<string | null> = [
  ...["Escape", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"],
  ...["F9", "F10", "F11", "F12", "Delete", null],
  ...["Backquote", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5"],
  ...["Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal"],
  ...["Backspace", "Home"],
  ...["Tab", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU"],
  ...["KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight", "Backslash"],
  "PageUp",
  ...["CapsLock", "KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ"],
  ...["KeyK", "KeyL", "Semicolon", "Quote", "Enter", "PageDown"],
  ...["ShiftLeft", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM"],
  ...["Comma", "Period", "Slash", "ShiftRight", "ArrowUp", "End"],
  ...["ControlLeft", "MetaLeft", "AltLeft", "Space", "AltRight", null],
  ...["ControlRight", "ArrowLeft", "ArrowDown", "ArrowRight"],
];
