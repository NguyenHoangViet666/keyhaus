import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  BANNER_HEIGHT,
  BANNER_KEYBOARD,
  BANNER_WIDTH,
  KEY_CODES_75,
  keyboardArt,
  round,
} from "@/lib/ui/keyboard-art";
import { rollingCells, rollingDirection } from "@/lib/ui/rolling";

import { COLORS } from "../../scripts/seed/catalog";
import { heroKeyboardBannerSvg } from "../../scripts/seed/svg";

describe("rollingCells", () => {
  const changed = (from: string, to: string) =>
    rollingCells(from, to)
      .filter((cell) => cell.from !== cell.to)
      .map((cell) => `${cell.from}>${cell.to}`);

  it("rolls only the digits that change", () => {
    expect(changed("2.890.000₫", "2.690.000₫")).toEqual(["8>6"]);
    expect(changed("02:14:33", "02:14:32")).toEqual(["3>2"]);
    expect(changed("150.000₫", "150.000₫")).toEqual([]);
  });

  it("lines numbers up from the right", () => {
    expect(changed("990.000₫", "1.990.000₫")).toEqual([">1", ">."]);
    expect(changed("1.990.000₫", "990.000₫")).toEqual(["1>", ".>"]);
  });

  it("gives back both texts", () => {
    const cells = rollingCells("990.000₫", "1.250.000₫");
    expect(cells.map((cell) => cell.from).join("")).toBe("990.000₫");
    expect(cells.map((cell) => cell.to).join("")).toBe("1.250.000₫");
  });
});

describe("rollingDirection", () => {
  it("goes up with the amount and down with it", () => {
    expect(rollingDirection("990.000₫", "1.990.000₫")).toBe("up");
    expect(rollingDirection("1.990.000₫", "990.000₫")).toBe("down");
    expect(rollingDirection("02:14:00", "02:13:59")).toBe("down");
    expect(rollingDirection("--:--:--", "02:14:33")).toBe("up");
  });
});

describe("the banner keyboard", () => {
  const colors = COLORS.GR.colors;
  const art = keyboardArt(
    BANNER_KEYBOARD.layout,
    colors,
    BANNER_KEYBOARD.pictureWidth,
    BANNER_KEYBOARD.pictureHeight,
  );
  const keyOf = (code: string) => {
    const key = art.keys[KEY_CODES_75.indexOf(code)];
    if (!key) throw new Error(`No key for ${code}`);
    return key;
  };

  it("has one code per key, and none for the knob", () => {
    expect(KEY_CODES_75).toHaveLength(art.keys.length);
    const codes = KEY_CODES_75.filter((code) => code !== null);
    expect(new Set(codes).size).toBe(codes.length);
    expect(KEY_CODES_75[art.keys.findIndex((key) => key.role === "knob")]).toBe(
      null,
    );
  });

  it("puts the codes where the keys are", () => {
    expect(keyOf("Escape").role).toBe("accent");
    const widest = Math.max(...art.keys.map((key) => key.w));
    expect(keyOf("Space").w).toBe(widest);
    // Rows are staggered: Q, A and Z each start a bit further right.
    expect(keyOf("KeyQ").x).toBeLessThan(keyOf("KeyA").x);
    expect(keyOf("KeyA").x).toBeLessThan(keyOf("KeyZ").x);
    expect(keyOf("Enter").y).toBe(keyOf("KeyA").y);
    expect(keyOf("ArrowUp").x).toBe(keyOf("ArrowDown").x);
  });

  it("is the keyboard of the banner photo", () => {
    const file = path.join(
      import.meta.dirname,
      "../../public/seed/banner-hero-f75-pro.svg",
    );
    const photo = readFileSync(file, "utf8");
    expect(photo).toBe(heroKeyboardBannerSvg("Ferrum Labs F75 Pro", colors));
    expect(photo).toContain(`viewBox="0 0 ${BANNER_WIDTH} ${BANNER_HEIGHT}"`);
    for (const key of art.keys.filter(({ role }) => role !== "knob")) {
      expect(photo).toContain(`x="${round(key.x)}" y="${round(key.y)}"`);
    }
  });
});
