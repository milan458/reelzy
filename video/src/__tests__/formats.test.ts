import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DEFAULT_BRAND, DEFAULT_PLANS } from "../defaults";
import {
  FORMAT_IDS,
  finishedSeconds,
  formatMismatch,
  outputSize,
  validateBrand,
  validatePlan,
  type ValidationError,
  type ValidationResult,
} from "../schema";

type Json = any;
const readExample = (name: string): Json =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../../examples/${name}`, import.meta.url)), "utf8"));

function expectError<T>(result: ValidationResult<T>, path: string, fragment: string) {
  if (result.ok) throw new Error("expected validation to fail, but it passed");
  const at = result.errors.filter((e: ValidationError) => e.path === path);
  expect(at.length, `no error at ${path}; got ${JSON.stringify(result.errors)}`).toBeGreaterThan(0);
  expect(at.map((e) => e.message).join(" | ")).toContain(fragment);
}

describe("example files on disk", () => {
  it("still validate", () => {
    expect(validatePlan(readExample("demo-reel.plan.json")).ok).toBe(true);
    expect(validateBrand(readExample("brand.json")).ok).toBe(true);
  });
});

describe("default props", () => {
  it.each(FORMAT_IDS)("the %s default plan is valid for its own format", (id) => {
    const plan = JSON.parse(JSON.stringify(DEFAULT_PLANS[id]));
    const result = validatePlan(plan);
    expect(result.ok ? [] : result.errors).toEqual([]);
    expect(plan.format).toBe(id);
    expect(formatMismatch(plan, id)).toBeNull();
  });

  it("the default brand is valid", () => {
    expect(validateBrand(JSON.parse(JSON.stringify(DEFAULT_BRAND))).ok).toBe(true);
  });

  it("the store-preview default is 15 to 30 s with no end card", () => {
    const plan = DEFAULT_PLANS["store-preview"];
    expect(plan.endCard).toBeUndefined();
    expect(finishedSeconds(plan)).toBeGreaterThanOrEqual(15);
    expect(finishedSeconds(plan)).toBeLessThanOrEqual(30);
  });
});

describe("store-preview sizes (3a)", () => {
  const sized = (format: string, aspect: string) => ({ format, output: { aspect, fps: 30, maxSeconds: 30 } }) as any;

  it("uses Apple's sizes for 9:16 and 16:9", () => {
    expect(outputSize(sized("store-preview", "9:16"))).toEqual({ width: 886, height: 1920 });
    expect(outputSize(sized("store-preview", "16:9"))).toEqual({ width: 1920, height: 886 });
  });

  it("other formats keep the plain sizes", () => {
    expect(outputSize(sized("walkthrough", "9:16"))).toEqual({ width: 1080, height: 1920 });
    expect(outputSize(sized("walkthrough", "16:9"))).toEqual({ width: 1920, height: 1080 });
  });

  it("1:1 is a validation error for store-preview", () => {
    const plan = JSON.parse(JSON.stringify(DEFAULT_PLANS["store-preview"]));
    plan.output.aspect = "1:1";
    expectError(validatePlan(plan), "output.aspect", '"1:1" is not allowed for a store-preview');
  });

  it("1:1 is still fine for a walkthrough, and outputSize refuses it for store-preview", () => {
    const plan = JSON.parse(JSON.stringify(DEFAULT_PLANS.walkthrough));
    plan.output.aspect = "1:1";
    expect(validatePlan(plan).ok).toBe(true);
    expect(() => outputSize(sized("store-preview", "1:1"))).toThrow(/store-preview/);
  });
});

describe("image sources (3b)", () => {
  const withImage = (scene: Json = {}): Json => {
    const plan = JSON.parse(JSON.stringify(DEFAULT_PLANS["demo-reel"]));
    plan.sources.img1 = { path: "/tmp/shot.png", kind: "image", width: 1206, height: 2622, duration: 0, hasAudio: false };
    plan.scenes.push({ id: "s4", source: "img1", start: 0, end: 3, beat: "CTA", reason: "A still image.", ...scene });
    return plan;
  };

  it("accepts an image scene that starts at 0 and stays 3 s, despite duration 0", () => {
    const result = validatePlan(withImage());
    expect(result.ok ? [] : result.errors).toEqual([]);
  });

  it("accepts the limits 0.8 s and 8 s", () => {
    expect(validatePlan(withImage({ end: 0.8 })).ok).toBe(true);
    expect(validatePlan(withImage({ end: 8 })).ok).toBe(true);
  });

  it("counts image seconds in the finished length", () => {
    const result = validatePlan(withImage());
    if (!result.ok) throw new Error("should validate");
    expect(finishedSeconds(result.value)).toBeCloseTo(15.86, 6);
  });

  it("rejects a start other than 0", () => {
    expectError(validatePlan(withImage({ start: 1 })), "scenes[3].start", "a scene on an image source starts at 0");
  });

  it("rejects more than 8 s on screen", () => {
    expectError(validatePlan(withImage({ end: 9 })), "scenes[3].end", "9 is above 8 s");
  });

  it("rejects less than 0.8 s on screen", () => {
    expectError(validatePlan(withImage({ end: 0.5 })), "scenes[3].end", "the minimum is 0.8 s");
  });

  it("rejects a speed other than 1", () => {
    expectError(validatePlan(withImage({ speed: 2 })), "scenes[3].speed", "must not set a speed");
  });

  it("applies the unchanged zoom rules", () => {
    const zoom = { at: 1, hold: 1, rect: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, scale: 2 };
    expect(validatePlan(withImage({ zooms: [zoom] })).ok).toBe(true);
    expectError(validatePlan(withImage({ zooms: [{ ...zoom, at: 3.5 }] })), "scenes[3].zooms[0].at", "after the scene ends (3)");
  });

  it("still applies end <= duration to screen sources", () => {
    const plan = withImage();
    plan.scenes[2].end = 20;
    expectError(validatePlan(plan), "scenes[2].end", "after the source ends (16.34)");
  });

  it("an image source must have duration 0", () => {
    const plan = withImage();
    plan.sources.img1.duration = 5;
    expectError(validatePlan(plan), "sources.img1.duration", "is not 0");
  });
});

describe("format must match the template (3c)", () => {
  it("returns null when they match", () => {
    for (const id of FORMAT_IDS) expect(formatMismatch({ format: id }, id)).toBeNull();
  });

  it("names both when they differ", () => {
    expect(formatMismatch({ format: "demo-reel" }, "store-preview")).toBe(
      'plan format "demo-reel" cannot be rendered by the "store-preview" template',
    );
  });
});
