/**
 * Product pictures for the seed, drawn as plain SVG (PLAN 11: no images from
 * the internet). Flat colours only, no gradients. Output is deterministic so
 * re-running the seed rewrites identical files.
 *
 * Product images are 1200x900 with a transparent background: the storefront
 * puts them on `--paper-2`, in light and dark mode alike.
 */

import {
  BANNER_HEIGHT,
  BANNER_KEYBOARD,
  BANNER_PAPER,
  BANNER_RULE,
  BANNER_WIDTH,
  capFace,
  keyboardArt,
  round as n,
  shade,
  SIGNAL,
  type KeyboardColors,
  type KeyboardLayout,
} from "@/lib/ui/keyboard-art";

export type { KeyboardColors, KeyboardLayout };

export const PRODUCT_IMAGE_WIDTH = 1200;
export const PRODUCT_IMAGE_HEIGHT = 900;

const W = PRODUCT_IMAGE_WIDTH;
const H = PRODUCT_IMAGE_HEIGHT;

const INK = "#151515";

const escapeXml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function svgDocument(
  width: number,
  height: number,
  title: string,
  body: string,
): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">`,
    `<title>${escapeXml(title)}</title>`,
    body,
    "</svg>",
    "",
  ].join("\n");
}

/** Relative luminance below the midpoint. */
function isDark(hex: string): boolean {
  const value = Number.parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 0xff;
  const g = (value >> 8) & 0xff;
  const b = value & 0xff;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}

const rect = (
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  extra = "",
) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${extra ? ` ${extra}` : ""}/>`;

const polygon = (points: Array<[number, number]>, fill: string, extra = "") =>
  `<polygon points="${points.map(([x, y]) => `${n(x)},${n(y)}`).join(" ")}" fill="${fill}"${extra ? ` ${extra}` : ""}/>`;

// ---------------------------------------------------------------------------
// Keyboards

function keycap(
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  legend?: { text: string; color: string; size: number },
): string {
  const side = shade(color, 0.78);
  const face = capFace({ x, y, w, h });
  const parts = [
    rect(x, y, w, h, side, `rx="${n(Math.min(w, h) * 0.12)}"`),
    rect(face.x, face.y, face.w, face.h, color, `rx="${n(face.r)}"`),
  ];
  if (legend) {
    parts.push(
      `<text x="${n(x + w * 0.18)}" y="${n(y + h * 0.05 + legend.size * 1.1)}" font-family="ui-monospace, monospace" font-size="${n(legend.size)}" fill="${legend.color}">${escapeXml(legend.text)}</text>`,
    );
  }
  return parts.join("");
}

/** Top view of a keyboard: case + every keycap of the layout. */
export function keyboardTopSvg(
  title: string,
  layout: KeyboardLayout,
  colors: KeyboardColors,
): string {
  const art = keyboardArt(layout, colors, W, H);
  const parts = art.case.map((part) =>
    rect(part.x, part.y, part.w, part.h, part.fill, `rx="${n(part.r)}"`),
  );
  for (const key of art.keys) {
    if (key.role === "knob") {
      const x = n(key.x + key.w / 2);
      const y = n(key.y + key.h / 2);
      const r = Math.min(key.w, key.h) * 0.46;
      parts.push(
        `<circle cx="${x}" cy="${y}" r="${n(r)}" fill="${shade(colors.case, 0.6)}"/>`,
        `<circle cx="${x}" cy="${y}" r="${n(r * 0.82)}" fill="${shade(colors.case, 0.9)}"/>`,
      );
      continue;
    }
    parts.push(keycap(key.x, key.y, key.w, key.h, key.color));
  }
  return svgDocument(W, H, title, parts.join("\n"));
}

/** Side profile: case wedge + keycap rows, shows typing angle and profile. */
export function keyboardSideSvg(title: string, colors: KeyboardColors): string {
  const unit = 120;
  const rows = 6;
  const length = rows * unit + 80;
  const x0 = (W - length) / 2;
  const baseY = 640;
  const front = 70;
  const back = 130;
  const parts: string[] = [
    rect(x0 + 30, baseY, 40, 14, INK, `rx="4"`),
    rect(x0 + length - 70, baseY, 40, 14, INK, `rx="4"`),
    polygon(
      [
        [x0, baseY],
        [x0 + length, baseY],
        [x0 + length, baseY - back],
        [x0, baseY - front],
      ],
      colors.case,
    ),
    polygon(
      [
        [x0, baseY],
        [x0 + length, baseY],
        [x0 + length, baseY - 18],
        [x0, baseY - 12],
      ],
      shade(colors.case, 0.75),
    ),
  ];
  // Cherry-like profile: rows get taller towards the back, top surfaces tilt.
  const heights = [62, 58, 56, 60, 70, 74];
  for (let i = 0; i < rows; i += 1) {
    const left = x0 + 40 + i * unit + 6;
    const right = left + unit - 12;
    const surface = (x: number) =>
      baseY - front - ((x - x0) / length) * (back - front) + 8;
    const top = heights[i] ?? 60;
    const tilt = i < 3 ? 8 : -8;
    const color =
      i === 0 ? colors.mod : i === rows - 1 ? colors.mod : colors.keycap;
    parts.push(
      polygon(
        [
          [left, surface(left)],
          [right, surface(right)],
          [right - 10, surface(right) - top - tilt],
          [left + 10, surface(left) - top + tilt],
        ],
        color,
      ),
      polygon(
        [
          [left + 10, surface(left) - top + tilt],
          [right - 10, surface(right) - top - tilt],
          [right - 14, surface(right) - top - tilt - 6],
          [left + 14, surface(left) - top + tilt - 6],
        ],
        shade(color, 0.85),
      ),
    );
  }
  parts.push(
    rect(
      x0 + length - 4,
      baseY - back + 30,
      26,
      18,
      shade(colors.case, 0.6),
      `rx="3"`,
    ),
  );
  return svgDocument(W, H, title, parts.join("\n"));
}

// ---------------------------------------------------------------------------
// Boxes in oblique projection (switches, wrist rests)

function box(
  x: number,
  y: number,
  w: number,
  depth: number,
  h: number,
  color: string,
  extra = "",
): string {
  const dx = depth * 0.55;
  const dy = depth * 0.4;
  return [
    polygon(
      [
        [x, y],
        [x + w, y],
        [x + w + dx, y - dy],
        [x + dx, y - dy],
      ],
      shade(color, 1.18),
      extra,
    ),
    polygon(
      [
        [x + w, y],
        [x + w + dx, y - dy],
        [x + w + dx, y - dy + h],
        [x + w, y + h],
      ],
      shade(color, 0.72),
      extra,
    ),
    rect(x, y, w, h, color, extra),
  ].join("");
}

export type SwitchColors = {
  housingTop: string;
  housingBottom: string;
  stem: string;
};

/** Mechanical switch seen at an angle: bottom housing, top housing, stem, pins. */
export function switchSvg(title: string, colors: SwitchColors): string {
  const x = 420;
  const y = 470;
  const size = 300;
  const parts = [
    rect(x + 70, y + 150, 14, 70, "#B08D3C"),
    rect(x + 200, y + 150, 14, 60, "#B08D3C"),
    rect(x + 135, y + 150, 30, 40, shade(colors.housingBottom, 0.8)),
    box(x, y, size, size * 0.9, 150, colors.housingBottom),
    box(
      x + 15,
      y - 100,
      size - 30,
      size * 0.8,
      100,
      colors.housingTop,
      `opacity="0.92"`,
    ),
  ];
  const cx = x + 15 + (size - 30) / 2 + size * 0.8 * 0.55 * 0.5;
  const cy = y - 100 - size * 0.8 * 0.4 * 0.5;
  parts.push(
    box(cx - 45, cy + 10, 90, 60, 70, colors.stem),
    rect(cx - 30, cy - 48, 60, 14, shade(colors.stem, 0.75)),
    rect(cx - 7, cy - 70, 14, 58, shade(colors.stem, 0.75)),
  );
  return svgDocument(W, H, title, parts.join("\n"));
}

/** Switch seen from the top: housing, cross stem, LED window. */
export function switchTopSvg(title: string, colors: SwitchColors): string {
  const size = 440;
  const x = (W - size) / 2;
  const y = (H - size) / 2;
  const cx = W / 2;
  const cy = H / 2;
  const parts = [
    rect(
      x - 20,
      y - 20,
      size + 40,
      size + 40,
      shade(colors.housingBottom, 0.8),
      `rx="28"`,
    ),
    rect(x, y, size, size, colors.housingTop, `rx="22"`),
    rect(cx - 70, y + 40, 140, 50, shade(colors.housingTop, 0.7), `rx="8"`),
    rect(
      cx - 110,
      cy - 90,
      220,
      220,
      shade(colors.housingTop, 0.88),
      `rx="16"`,
    ),
    rect(cx - 80, cy - 14, 160, 40, colors.stem, `rx="6"`),
    rect(cx - 20, cy - 74, 40, 160, colors.stem, `rx="6"`),
  ];
  return svgDocument(W, H, title, parts.join("\n"));
}

// ---------------------------------------------------------------------------
// Keycap sets

export type KeycapColors = {
  base: string;
  mod: string;
  accent: string;
  legend: string;
  modLegend: string;
};

export function keycapSetSvg(title: string, colors: KeycapColors): string {
  const unit = 104;
  const rows: Array<Array<[string, number, "base" | "mod" | "accent"]>> = [
    [
      ["Esc", 1, "accent"],
      ["1", 1, "base"],
      ["2", 1, "base"],
      ["3", 1, "base"],
      ["4", 1, "base"],
      ["5", 1, "base"],
      ["6", 1, "base"],
      ["7", 1, "base"],
    ],
    [
      ["Tab", 1.5, "mod"],
      ["Q", 1, "base"],
      ["W", 1, "base"],
      ["E", 1, "base"],
      ["R", 1, "base"],
      ["T", 1, "base"],
      ["Y", 1, "base"],
      ["U", 0.5, "base"],
    ],
    [
      ["Caps", 1.75, "mod"],
      ["A", 1, "base"],
      ["S", 1, "base"],
      ["D", 1, "base"],
      ["F", 1, "base"],
      ["G", 1, "base"],
      ["H", 1, "base"],
    ],
    [
      ["Shift", 2.25, "mod"],
      ["Z", 1, "base"],
      ["X", 1, "base"],
      ["C", 1, "base"],
      ["V", 1, "base"],
      ["B", 1, "base"],
      ["Enter", 0.75, "accent"],
    ],
  ];
  const x0 = (W - unit * 8) / 2;
  const y0 = (H - unit * 4) / 2;
  const parts: string[] = [];
  rows.forEach((keys, r) => {
    let x = x0;
    for (const [label, width, kind] of keys) {
      const color =
        kind === "accent"
          ? colors.accent
          : kind === "mod"
            ? colors.mod
            : colors.base;
      const legendColor = kind === "base" ? colors.legend : colors.modLegend;
      const visible = width >= 1;
      if (visible) {
        parts.push(
          keycap(x + 4, y0 + r * unit + 4, width * unit - 8, unit - 8, color, {
            text: label,
            color: legendColor,
            size: label.length > 2 ? 18 : 24,
          }),
        );
      } else {
        parts.push(
          keycap(x + 4, y0 + r * unit + 4, width * unit - 8, unit - 8, color),
        );
      }
      x += width * unit;
    }
  });
  return svgDocument(W, H, title, parts.join("\n"));
}

/** One large keycap seen from the side and from the top. */
export function keycapDetailSvg(title: string, colors: KeycapColors): string {
  const parts = [
    polygon(
      [
        [250, 620],
        [550, 620],
        [510, 330],
        [290, 350],
      ],
      colors.base,
    ),
    polygon(
      [
        [290, 350],
        [510, 330],
        [500, 300],
        [300, 320],
      ],
      shade(colors.base, 0.85),
    ),
    rect(380, 620, 40, 60, shade(colors.base, 0.7)),
    keycap(690, 300, 300, 300, colors.base, {
      text: "K",
      color: colors.legend,
      size: 96,
    }),
    rect(690, 640, 300, 12, colors.accent),
  ];
  return svgDocument(W, H, title, parts.join("\n"));
}

// ---------------------------------------------------------------------------
// Wrist rests

export type WristRestFinish = "wood" | "resin" | "leather";

export function wristRestSvg(
  title: string,
  color: string,
  finish: WristRestFinish,
): string {
  const x = 170;
  const y = 470;
  const w = 760;
  const depth = 200;
  const parts = [
    box(x, y, w, depth, 70, color, finish === "resin" ? `opacity="0.85"` : ""),
  ];
  const dx = depth * 0.55;
  const dy = depth * 0.4;
  if (finish === "wood") {
    for (let i = 1; i <= 5; i += 1) {
      const t = i / 6;
      parts.push(
        `<path d="M${n(x + dx * t + 20)} ${n(y - dy * t)} C ${n(x + w * 0.3)} ${n(y - dy * t - 14)}, ${n(x + w * 0.6)} ${n(y - dy * t + 14)}, ${n(x + w + dx * t - 20)} ${n(y - dy * t)}" stroke="${shade(color, 0.7)}" stroke-width="3" fill="none"/>`,
      );
    }
  } else if (finish === "resin") {
    const flecks: Array<[number, number]> = [
      [0.2, 0.3],
      [0.35, 0.6],
      [0.5, 0.25],
      [0.62, 0.7],
      [0.78, 0.4],
      [0.9, 0.55],
    ];
    for (const [fx, fy] of flecks) {
      parts.push(
        `<circle cx="${n(x + w * fx + dx * fy)}" cy="${n(y - dy * fy)}" r="9" fill="${shade(color, 1.6)}" opacity="0.8"/>`,
      );
    }
  } else {
    parts.push(
      polygon(
        [
          [x + 16, y - 8],
          [x + w - 16, y - 8],
          [x + w + dx - 24, y - dy + 8],
          [x + dx + 16, y - dy + 8],
        ],
        "none",
        `stroke="${shade(color, 1.5)}" stroke-width="3" stroke-dasharray="10 8"`,
      ),
    );
  }
  return svgDocument(W, H, title, parts.join("\n"));
}

/** Cross-section: how high the rest sits next to the keyboard. */
export function wristRestSideSvg(title: string, color: string): string {
  const parts = [
    `<path d="M200 620 L1000 620 L1000 540 C 960 470, 600 450, 200 520 Z" fill="${color}"/>`,
    rect(200, 620, 800, 14, INK),
    rect(200, 652, 800, 4, SIGNAL),
  ];
  return svgDocument(W, H, title, parts.join("\n"));
}

// ---------------------------------------------------------------------------
// Mouse pads

export type PadPattern = "grid" | "topo" | "wave" | "felt";

function padPattern(
  pattern: PadPattern,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): string {
  const line = shade(color, isDark(color) ? 1.5 : 0.75);
  const out: string[] = [];
  if (pattern === "grid") {
    for (let gx = x + 40; gx < x + w; gx += 40) {
      out.push(
        `<line x1="${n(gx)}" y1="${n(y)}" x2="${n(gx)}" y2="${n(y + h)}" stroke="${line}" stroke-width="1.5"/>`,
      );
    }
    for (let gy = y + 40; gy < y + h; gy += 40) {
      out.push(
        `<line x1="${n(x)}" y1="${n(gy)}" x2="${n(x + w)}" y2="${n(gy)}" stroke="${line}" stroke-width="1.5"/>`,
      );
    }
  } else if (pattern === "topo") {
    const centers: Array<[number, number]> = [
      [0.3, 0.4],
      [0.72, 0.62],
    ];
    for (const [cxRatio, cyRatio] of centers) {
      for (let i = 1; i <= 7; i += 1) {
        out.push(
          `<ellipse cx="${n(x + w * cxRatio)}" cy="${n(y + h * cyRatio)}" rx="${n(i * 34 + (i % 2) * 9)}" ry="${n(i * 22)}" transform="rotate(${-12 + i * 3} ${n(x + w * cxRatio)} ${n(y + h * cyRatio)})" stroke="${line}" stroke-width="2" fill="none"/>`,
        );
      }
    }
  } else if (pattern === "wave") {
    for (let wy = y + 30; wy < y + h; wy += 34) {
      let d = `M${n(x)} ${n(wy)}`;
      for (let wx = x; wx < x + w; wx += 60) {
        d += ` q 15 -14 30 0 t 30 0`;
      }
      out.push(
        `<path d="${d}" stroke="${line}" stroke-width="2" fill="none"/>`,
      );
    }
  } else {
    for (let fy = y + 18; fy < y + h; fy += 22) {
      for (
        let fx = x + 18 + ((fy - y) % 44 === 18 ? 11 : 0);
        fx < x + w;
        fx += 22
      ) {
        out.push(`<circle cx="${n(fx)}" cy="${n(fy)}" r="2" fill="${line}"/>`);
      }
    }
  }
  return out.join("");
}

export function mousePadSvg(
  title: string,
  color: string,
  pattern: PadPattern,
): string {
  const w = 980;
  const h = 520;
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  const parts = [
    `<defs><clipPath id="pad"><rect x="${n(x)}" y="${n(y)}" width="${w}" height="${h}" rx="22"/></clipPath></defs>`,
    rect(x, y + 10, w, h, shade(color, 0.6), `rx="22"`),
    rect(x, y, w, h, color, `rx="22"`),
    `<g clip-path="url(#pad)">${padPattern(pattern, x, y, w, h, color)}</g>`,
    rect(
      x + 8,
      y + 8,
      w - 16,
      h - 16,
      "none",
      `rx="16" stroke="${shade(color, 0.55)}" stroke-width="3" stroke-dasharray="9 6"`,
    ),
    rect(x + w - 150, y + h - 60, 110, 26, SIGNAL),
  ];
  return svgDocument(W, H, title, parts.join("\n"));
}

/** Close-up of a corner: stitched edge and rubber base thickness. */
export function mousePadDetailSvg(
  title: string,
  color: string,
  pattern: PadPattern,
): string {
  const parts = [
    `<defs><clipPath id="corner"><rect x="150" y="150" width="900" height="560" rx="70"/></clipPath></defs>`,
    rect(150, 190, 900, 560, "#2A2A2A", `rx="70"`),
    rect(150, 150, 900, 560, color, `rx="70"`),
    `<g clip-path="url(#corner)">${padPattern(pattern, 150, 150, 900, 560, color)}</g>`,
    rect(
      180,
      180,
      840,
      500,
      "none",
      `rx="48" stroke="${shade(color, 0.5)}" stroke-width="8" stroke-dasharray="22 14"`,
    ),
  ];
  return svgDocument(W, H, title, parts.join("\n"));
}

// ---------------------------------------------------------------------------
// Cables and tools

export function coiledCableSvg(title: string, color: string): string {
  const parts: string[] = [
    rect(120, 430, 90, 40, "#9A9A9A", `rx="10"`),
    rect(210, 438, 40, 24, "#C8C8C8", `rx="4"`),
    `<path d="M250 450 L420 450" stroke="${color}" stroke-width="16" stroke-linecap="round" fill="none"/>`,
  ];
  for (let i = 0; i < 12; i += 1) {
    parts.push(
      `<ellipse cx="${430 + i * 26}" cy="450" rx="18" ry="44" stroke="${color}" stroke-width="12" fill="none"/>`,
    );
  }
  parts.push(
    `<path d="M730 450 L820 450" stroke="${color}" stroke-width="16" stroke-linecap="round" fill="none"/>`,
    rect(820, 420, 80, 60, "#8C8C8C", `rx="12"`),
    rect(900, 428, 30, 44, SIGNAL, `rx="6"`),
    `<path d="M930 450 L1010 450" stroke="${color}" stroke-width="16" stroke-linecap="round" fill="none"/>`,
    rect(1010, 432, 60, 36, "#9A9A9A", `rx="8"`),
    rect(1070, 440, 20, 20, "#C8C8C8", `rx="3"`),
  );
  return svgDocument(W, H, title, parts.join("\n"));
}

export function pullerSvg(title: string): string {
  const parts = [
    `<path d="M380 700 L380 330 Q380 230 470 230 Q560 230 560 330 L560 700" stroke="#9A9A9A" stroke-width="14" fill="none"/>`,
    `<path d="M430 700 L430 360 Q430 300 470 300 Q510 300 510 360 L510 700" stroke="#9A9A9A" stroke-width="10" fill="none"/>`,
    rect(350, 640, 240, 110, INK, `rx="14"`),
    `<path d="M700 700 L700 300 M800 700 L800 300" stroke="#7A7A7A" stroke-width="16" stroke-linecap="round"/>`,
    `<path d="M690 300 L710 260 M790 300 L810 260" stroke="#7A7A7A" stroke-width="10" stroke-linecap="round"/>`,
    rect(670, 620, 160, 120, SIGNAL, `rx="14"`),
  ];
  return svgDocument(W, H, title, parts.join("\n"));
}

export function lubeKitSvg(title: string): string {
  const parts = [
    rect(330, 420, 280, 260, "#E8E1CF", `rx="18"`),
    rect(310, 370, 320, 70, INK, `rx="12"`),
    rect(360, 520, 220, 80, SIGNAL),
    `<path d="M720 700 L900 320" stroke="${INK}" stroke-width="18" stroke-linecap="round"/>`,
    polygon(
      [
        [880, 330],
        [930, 350],
        [960, 270],
        [915, 255],
      ],
      "#C9B48A",
    ),
  ];
  return svgDocument(W, H, title, parts.join("\n"));
}

// ---------------------------------------------------------------------------
// Banners (wide, with a flat background: text is laid over them in HTML)

export const HERO_BANNER_WIDTH = BANNER_WIDTH;
export const HERO_BANNER_HEIGHT = BANNER_HEIGHT;
export const STRIP_BANNER_WIDTH = 1600;
export const STRIP_BANNER_HEIGHT = 200;

/** Re-frames a product drawing inside a wider banner. */
function embed(svg: string, x: number, y: number, width: number): string {
  const inner = svg
    .replace(/^<svg[^>]*>\n<title>[^<]*<\/title>\n/, "")
    .replace(/<\/svg>\n?$/, "");
  const height = (width * H) / W;
  return `<svg x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" viewBox="0 0 ${W} ${H}">${inner}</svg>`;
}

export function heroKeyboardBannerSvg(
  title: string,
  colors: KeyboardColors,
): string {
  const parts = [
    rect(0, 0, HERO_BANNER_WIDTH, HERO_BANNER_HEIGHT, BANNER_PAPER),
    rect(
      0,
      HERO_BANNER_HEIGHT - BANNER_RULE,
      HERO_BANNER_WIDTH,
      BANNER_RULE,
      SIGNAL,
    ),
    embed(
      keyboardTopSvg(title, BANNER_KEYBOARD.layout, colors),
      BANNER_KEYBOARD.x,
      BANNER_KEYBOARD.y,
      BANNER_KEYBOARD.width,
    ),
  ];
  return svgDocument(
    HERO_BANNER_WIDTH,
    HERO_BANNER_HEIGHT,
    title,
    parts.join("\n"),
  );
}

export function heroSwitchBannerSvg(
  title: string,
  switches: SwitchColors[],
): string {
  const parts = [rect(0, 0, HERO_BANNER_WIDTH, HERO_BANNER_HEIGHT, INK)];
  switches.slice(0, 3).forEach((colors, i) => {
    parts.push(
      embed(switchSvg(title, colors), 640 + i * 300, 120 + (i % 2) * 40, 420),
    );
  });
  parts.push(rect(0, 0, 16, HERO_BANNER_HEIGHT, SIGNAL));
  return svgDocument(
    HERO_BANNER_WIDTH,
    HERO_BANNER_HEIGHT,
    title,
    parts.join("\n"),
  );
}

export function stripBannerSvg(title: string): string {
  const parts = [rect(0, 0, STRIP_BANNER_WIDTH, STRIP_BANNER_HEIGHT, INK)];
  for (let i = 0; i < 14; i += 1) {
    const x = 860 + i * 52;
    parts.push(
      keycap(x, 60 + (i % 2) * 12, 44, 44, i % 5 === 0 ? SIGNAL : "#3A3A38"),
    );
  }
  return svgDocument(
    STRIP_BANNER_WIDTH,
    STRIP_BANNER_HEIGHT,
    title,
    parts.join("\n"),
  );
}
