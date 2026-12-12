import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND } from "../defaults";
import { phoneGeometry } from "../parts/DeviceFrame";
import { fitText } from "../parts/fit";
import { FONT_LOADERS, pickWeights, resolvedWeight } from "../parts/fonts";
import { captionTimings, ctaTextColor, endCardTimings, hookTimings, splitEmphasis } from "../parts/timing";
import { FONT_LIST, contrastRatio } from "../schema";

describe("pickWeights", () => {
  it("falls back to the one available weight", () => {
    expect(pickWeights([500, 600, 800], [400])).toEqual([400]);
  });
  it("keeps requested weights when all are available", () => {
    const all = [100, 200, 300, 400, 500, 600, 700, 800, 900];
    expect(pickWeights([500, 600, 800], all)).toEqual([500, 600, 800]);
  });
  it("picks the heavier weight on a tie", () => {
    expect(pickWeights([500], [400, 600])).toEqual([600]);
  });
  it("picks the nearest weight", () => {
    expect(pickWeights([800], [400, 700])).toEqual([700]);
  });
});

describe("font loaders", () => {
  it.each([...FONT_LIST])("%s has a loader and real weights", (name) => {
    const font = FONT_LOADERS[name];
    expect(font).toBeDefined();
    expect(font.available.length).toBeGreaterThan(0);
    const picked = pickWeights([500, 600, 800], font.available);
    expect(picked.length).toBeGreaterThan(0);
    for (const w of picked) expect(font.available).toContain(w);
  });
});

describe("fitText", () => {
  const measure = (text: string, size: number) => text.length * size * 0.5;
  it("fits at the first size", () => {
    const r = fitText({ words: ["aa", "bb"], measure, maxWidth: 200, maxLines: 2, sizes: [40, 30] });
    expect(r).toEqual({ fontSize: 40, lines: [["aa", "bb"]] });
  });
  it("shrinks when the first size is too big", () => {
    // "aa bb cc" = 8 chars: 160 at 40 (3 lines of 2 > maxLines 2? "aa bb"=100,"cc"), use width 120.
    const r = fitText({ words: ["aaaa", "bbbb", "cccc"], measure, maxWidth: 120, maxLines: 1, sizes: [40, 20, 10] });
    // at 40: "aaaa"=80 fits alone, 3 lines > 1. at 20: "aaaa bbbb cccc"=14*10=140 > 120. at 10: 70 fits.
    expect(r.fontSize).toBe(10);
    expect(r.lines).toEqual([["aaaa", "bbbb", "cccc"]]);
    expect(r.overflow).toBeUndefined();
  });
  it("wraps greedily into two lines", () => {
    const r = fitText({ words: ["aaaa", "bbbb", "cccc"], measure, maxWidth: 100, maxLines: 2, sizes: [20] });
    expect(r.lines).toEqual([["aaaa", "bbbb"], ["cccc"]]);
  });
  it("flags overflow at every size and returns the last size", () => {
    const r = fitText({ words: ["a", "b", "c", "d"], measure, maxWidth: 10, maxLines: 1, sizes: [40, 30, 20] });
    expect(r.overflow).toBe(true);
    expect(r.fontSize).toBe(20);
    expect(r.lines.length).toBeGreaterThan(1);
  });
  it("counts a single over-long word as not fitting", () => {
    const r = fitText({ words: ["abcdefghij"], measure, maxWidth: 50, maxLines: 2, sizes: [40, 20] });
    expect(r.overflow).toBe(true);
    expect(r.fontSize).toBe(20);
    expect(r.lines).toEqual([["abcdefghij"]]);
  });
});

describe("hookTimings", () => {
  it("matches the look sheet at 30 fps", () => {
    const t = hookTimings(5, 2, 30);
    expect(t.wordStarts).toEqual([0, 4, 8, 12, 16]);
    expect(t.wordInFrames).toBe(12);
    expect(t.exitStart).toBe(52);
    expect(t.exitEnd).toBe(60);
  });
  it("doubles at 60 fps", () => {
    const t = hookTimings(5, 2, 60);
    expect(t.wordStarts).toEqual([0, 8, 16, 24, 32]);
    expect(t.wordInFrames).toBe(24);
    expect(t.exitStart).toBe(104);
    expect(t.exitEnd).toBe(120);
  });
  it.each([24, 30, 60])("never starts two words on one frame at %i fps", (fps) => {
    const starts = hookTimings(8, 2, fps).wordStarts;
    expect(new Set(starts).size).toBe(starts.length);
  });
});

describe("endCardTimings", () => {
  it.each([24, 30, 60])("never starts two things on one frame at %i fps", (fps) => {
    const t = endCardTimings(fps);
    const starts = [t.icon.start, t.name.start, t.cta.start, t.credit.start];
    expect(new Set(starts).size).toBe(4);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });
  it("uses a 5 frame stagger and 14 frame entrance at 30 fps", () => {
    const t = endCardTimings(30);
    expect([t.icon.start, t.name.start, t.cta.start, t.credit.start]).toEqual([0, 5, 10, 15]);
    expect(t.icon.length).toBe(14);
  });
});

describe("captionTimings", () => {
  it("fades in over 10 and out over the last 6 frames", () => {
    expect(captionTimings(90, 30)).toEqual({ inStart: 0, inEnd: 10, outStart: 84, outEnd: 90 });
  });
});

describe("splitEmphasis", () => {
  it("splits around the emphasis", () => {
    expect(splitEmphasis("Pick one and type its name", "one")).toEqual(["Pick ", "one", " and type its name"]);
  });
  it("returns the text alone without emphasis", () => {
    expect(splitEmphasis("Hello there")).toEqual(["Hello there", "", ""]);
    expect(splitEmphasis("Hello there", "")).toEqual(["Hello there", "", ""]);
  });
});

describe("ctaTextColor", () => {
  it("picks the background on a white accent", () => {
    expect(ctaTextColor("#FFFFFF", "#FFFFFF", "#000000")).toBe("#000000");
  });
  it("picks the higher contrast for the default brand", () => {
    const { accent, text, background } = DEFAULT_BRAND.colors;
    const picked = ctaTextColor(accent, text, background);
    const other = picked === text ? background : text;
    expect(contrastRatio(accent, picked)).toBeGreaterThanOrEqual(contrastRatio(accent, other));
  });
});

describe("phoneGeometry", () => {
  it("places a portrait phone", () => {
    const g = phoneGeometry(1206, 2622);
    expect(g.outer.left).toBe(245);
    expect(g.outer.top).toBe(470);
    expect(g.outer.width).toBe(590);
    expect(g.screen.left).toBe(257);
    expect(g.screen.top).toBe(482);
    expect(g.screen.width).toBe(566);
    expect(g.screen.height).toBeCloseTo((566 * 2622) / 1206, 2);
    expect(g.outer.height).toBeCloseTo(g.screen.height + 24, 6);
  });
  it("follows a landscape source", () => {
    expect(phoneGeometry(1920, 1080).screen.height).toBeCloseTo(318.375, 3);
  });
});

describe("resolvedWeight", () => {
  it("uses the weight that is really loaded", () => {
    expect(resolvedWeight("Bebas Neue", 800)).toBe(400);
    expect(resolvedWeight("Inter", 800)).toBe(800);
    expect(resolvedWeight("Instrument Serif", 600)).toBe(400);
  });
});
