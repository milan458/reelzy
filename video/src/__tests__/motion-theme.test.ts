import { describe, expect, it } from "vitest";
import exampleBrand from "../../../examples/brand.json";
import {
  CURVES,
  DURATIONS_AT_REFERENCE_FPS,
  curve,
  durationFrames,
  durationSeconds,
  secondsToFrames,
} from "../motion";
import { BrandSchema } from "../schema";
import { LAYOUT, mixHex, themeFromBrand } from "../theme";

describe("secondsToFrames", () => {
  it("converts with the given fps", () => {
    expect(secondsToFrames(1, 30)).toBe(30);
    expect(secondsToFrames(12.86, 30)).toBe(386);
    expect(secondsToFrames(0.8, 30)).toBe(24);
    expect(secondsToFrames(2, 60)).toBe(120);
    expect(secondsToFrames(0, 30)).toBe(0);
  });
});

describe("motion data", () => {
  it("holds the three named curves from the look sheet", () => {
    expect(CURVES.enter).toEqual([0.16, 1, 0.3, 1]);
    expect(CURVES.pan).toEqual([0.1, 0, 0.2, 1]);
    expect(CURVES.exit).toEqual([0.4, 0, 1, 1]);
  });

  it("holds every duration from the look sheet", () => {
    expect(DURATIONS_AT_REFERENCE_FPS).toMatchObject({
      zoomIn: 24,
      zoomOut: 18,
      pan: 20,
      hookWordIn: 12,
      hookWordGap: 4,
      hookOut: 8,
      captionIn: 10,
      captionOut: 6,
      cutSettle: 8,
      endCardIn: 14,
      endCardStagger: 5,
    });
  });

  it("converts durations with the composition fps", () => {
    expect(durationSeconds("zoomIn")).toBeCloseTo(0.8, 9);
    expect(durationFrames("zoomIn", 30)).toBe(24);
    expect(durationFrames("zoomIn", 60)).toBe(48);
    expect(durationFrames("captionOut", 30)).toBe(6);
  });

  it("curves start at 0, end at 1 and are never linear", () => {
    for (const name of ["enter", "pan", "exit"] as const) {
      const f = curve(name);
      expect(f(0)).toBeCloseTo(0, 6);
      expect(f(1)).toBeCloseTo(1, 6);
      expect(Math.abs(f(0.5) - 0.5)).toBeGreaterThan(0.05);
    }
    expect(curve("enter")(0.2)).toBeGreaterThan(0.5); // fast start, soft landing
    expect(curve("exit")(0.5)).toBeLessThan(0.5); // slow start
  });
});

describe("themeFromBrand", () => {
  const brand = BrandSchema.parse(exampleBrand);

  it("passes colours and fonts through", () => {
    const theme = themeFromBrand(brand);
    expect(theme.colors).toEqual({ background: "#0B0B10", text: "#FFFFFF", accent: "#7C5CFF", surface: "#1A1A22" });
    expect(theme.fonts).toEqual({ display: "Inter Tight", body: "Inter" });
  });

  it("derives a surface when absent", () => {
    const { surface: _surface, ...colors } = brand.colors;
    const theme = themeFromBrand({ ...brand, colors });
    expect(theme.colors.surface).toBe(mixHex("#0B0B10", "#FFFFFF", 0.1));
    expect(theme.colors.surface).toMatch(/^#[0-9A-F]{6}$/);
    expect(theme.colors.surface).not.toBe("#0B0B10");
  });

  it("holds the layout constants from the look sheet", () => {
    const { layout } = themeFromBrand(brand);
    expect(layout.safeBox).toEqual({ left: 60, right: 960, top: 220, bottom: 1500 });
    expect(layout.wordsBand).toEqual({ left: 72, right: 948, top: 240, bottom: 430 });
    expect(layout.phone.top).toBe(470);
    expect(layout.phone.width).toBe(590);
    expect(layout).toBe(LAYOUT);
  });

  it("keeps the words band inside the safe box", () => {
    const { safeBox, wordsBand } = LAYOUT;
    expect(wordsBand.left).toBeGreaterThanOrEqual(safeBox.left);
    expect(wordsBand.right).toBeLessThanOrEqual(safeBox.right);
    expect(wordsBand.top).toBeGreaterThanOrEqual(safeBox.top);
    expect(wordsBand.bottom).toBeLessThanOrEqual(safeBox.bottom);
  });
});

describe("mixHex", () => {
  it("mixes colours", () => {
    expect(mixHex("#000000", "#FFFFFF", 0)).toBe("#000000");
    expect(mixHex("#000000", "#FFFFFF", 1)).toBe("#FFFFFF");
    expect(mixHex("#000000", "#FFFFFF", 0.5)).toBe("#808080");
  });
});
