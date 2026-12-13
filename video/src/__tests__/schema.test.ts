import { describe, expect, it } from "vitest";
import examplePlan from "../../../examples/demo-reel.plan.json";
import exampleBrand from "../../../examples/brand.json";
import {
  contrastRatio,
  finishedSeconds,
  outputSize,
  timelineSpans,
  validateBrand,
  validatePlan,
  type ValidationError,
  type ValidationResult,
} from "../schema";

type Json = any;
const clone = (): Json => JSON.parse(JSON.stringify(examplePlan));
const cloneBrand = (): Json => JSON.parse(JSON.stringify(exampleBrand));

function errorsOf<T>(result: ValidationResult<T>): ValidationError[] {
  if (result.ok) throw new Error("expected validation to fail, but it passed");
  return result.errors;
}

/** Asserts that an error exists at `path` whose message contains `fragment`. */
function expectError<T>(result: ValidationResult<T>, path: string, fragment: string) {
  const errors = errorsOf(result);
  const at = errors.filter((e) => e.path === path);
  expect(at.length, `no error at ${path}; got ${JSON.stringify(errors)}`).toBeGreaterThan(0);
  expect(at.map((e) => e.message).join(" | ")).toContain(fragment);
}

/** A valid store-preview plan built from the example. */
function storePreview(): Json {
  const plan = clone();
  plan.format = "store-preview";
  delete plan.endCard;
  delete plan.hook;
  plan.scenes[0].start = 0;
  plan.scenes[0].end = 6;
  plan.scenes[1].zooms[0].scale = 1.5;
  plan.scenes[2].start = 10.5;
  plan.scenes[2].end = 16.3;
  delete plan.scenes[2].speed;
  return plan; // 6 + 3.8 + 5.8 = 15.6 s
}

describe("example files", () => {
  it("the example plan validates", () => {
    const result = validatePlan(examplePlan);
    expect(result.ok).toBe(true);
    if (result.ok) {
      // Defaults are filled in.
      expect(result.value.scenes[0]!.speed).toBe(1);
      expect(result.value.scenes[0]!.zooms![0]!.scale).toBe(1.5);
      expect(result.value.scenes[1]!.zooms![0]!.scale).toBe(1.8);
      expect(result.value.credit).toBe(true);
    }
  });

  it("the example brand validates", () => {
    expect(validateBrand(exampleBrand).ok).toBe(true);
  });

  it("the store-preview base used below is valid", () => {
    const result = validatePlan(storePreview());
    expect(result.ok ? [] : result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });
});

describe("invalid plans", () => {
  it("rejects an unknown key", () => {
    const plan = clone();
    plan.scenes[0].colour = "red";
    expectError(validatePlan(plan), "scenes[0].colour", 'unknown key "colour"');
  });

  it("rejects an unknown top-level key", () => {
    const plan = clone();
    plan.hooks = {};
    expectError(validatePlan(plan), "hooks", "unknown key");
  });

  it("rejects a wrong version", () => {
    const plan = clone();
    plan.version = 2;
    expectError(validatePlan(plan), "version", "must be 1 but is 2");
  });

  it("rejects a bad format", () => {
    const plan = clone();
    plan.format = "trailer";
    expectError(validatePlan(plan), "format", '"trailer" is not allowed');
  });

  it("rejects a scene whose source is not in sources", () => {
    const plan = clone();
    plan.scenes[1].source = "rec9";
    expectError(validatePlan(plan), "scenes[1].source", '"rec9" is not in sources');
  });

  it("rejects end before start", () => {
    const plan = clone();
    plan.scenes[0].start = 4;
    plan.scenes[0].end = 3;
    expectError(validatePlan(plan), "scenes[0].end", "is not after the scene start (4)");
  });

  it("rejects a scene past the end of its source", () => {
    const plan = clone();
    plan.scenes[2].end = 20;
    expectError(validatePlan(plan), "scenes[2].end", "20 is after the source ends (16.34)");
  });

  it("rejects a scene shorter than 0.8 s after speed", () => {
    const plan = clone();
    plan.scenes[2].start = 10.5;
    plan.scenes[2].end = 11.2; // 0.7 s of source at speed 1.25 is 0.56 s
    expectError(validatePlan(plan), "scenes[2].end", "scene lasts 0.56 s after speed");
  });

  it("rejects a zoom whose at is after the scene ends", () => {
    const plan = clone();
    plan.scenes[0].zooms[0].at = 14.2;
    expectError(validatePlan(plan), "scenes[0].zooms[0].at", "14.2 is after the scene ends (4.6)");
  });

  it("rejects a zoom whose at is before the scene starts", () => {
    const plan = clone();
    plan.scenes[0].zooms[0].at = 0.5;
    expectError(validatePlan(plan), "scenes[0].zooms[0].at", "0.5 is before the scene starts (1)");
  });

  it("rejects a zoom whose at + hold runs past the end", () => {
    const plan = clone();
    plan.scenes[0].zooms[0].at = 4.0;
    plan.scenes[0].zooms[0].hold = 1.6;
    expectError(validatePlan(plan), "scenes[0].zooms[0].hold", "at 4 + hold 1.6 = 5.6 is after the scene ends (4.6)");
  });

  it("rejects overlapping zooms", () => {
    const plan = clone();
    plan.scenes[1].zooms.push({ at: 6.0, hold: 1, rect: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, scale: 2 });
    expectError(validatePlan(plan), "scenes[1].zooms[1].at", "must not overlap");
  });

  it("rejects zooms that are out of order", () => {
    const plan = clone();
    plan.scenes[1].zooms.push({ at: 4.8, hold: 0.6, rect: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } });
    expectError(validatePlan(plan), "scenes[1].zooms[1].at", "ordered by at");
  });

  it("rejects a rect outside the frame", () => {
    const plan = clone();
    plan.scenes[0].zooms[0].rect = { x: 0.5, y: 0.32, w: 0.7, h: 0.2 };
    expectError(validatePlan(plan), "scenes[0].zooms[0].rect.w", "x 0.5 + w 0.7 = 1.2");
  });

  it("rejects a rect that is too small", () => {
    const plan = clone();
    plan.scenes[0].zooms[0].rect.h = 0.05;
    expectError(validatePlan(plan), "scenes[0].zooms[0].rect.h", "0.05 is below the minimum of 0.08");
  });

  it("rejects a zoom scale out of range", () => {
    const plan = clone();
    plan.scenes[1].zooms[0].scale = 4;
    expectError(validatePlan(plan), "scenes[1].zooms[0].scale", "4 is above the maximum of 3.5");
    plan.scenes[1].zooms[0].scale = 1.1;
    expectError(validatePlan(plan), "scenes[1].zooms[0].scale", "1.1 is below the minimum of 1.25");
  });

  it("rejects a caption emphasis that is missing from the text", () => {
    const plan = clone();
    plan.scenes[0].caption.emphasis = "recipes";
    expectError(validatePlan(plan), "scenes[0].caption.emphasis", '"recipes" is missing from the caption text');
  });

  it("rejects a caption emphasis that appears twice", () => {
    const plan = clone();
    plan.scenes[0].caption = { text: "Every look is a look", emphasis: "look" };
    expectError(validatePlan(plan), "scenes[0].caption.emphasis", "appears 2 times");
  });

  it("rejects a finished length over maxSeconds", () => {
    const plan = clone();
    plan.output.maxSeconds = 10;
    expectError(validatePlan(plan), "output.maxSeconds", "finished length 12.86 s is over the maximum (10 s)");
  });

  it("rejects a demo-reel without a hook", () => {
    const plan = clone();
    delete plan.hook;
    expectError(validatePlan(plan), "hook", "is required for a demo-reel");
  });

  it("rejects a demo-reel with one scene or under 8 s", () => {
    const plan = clone();
    plan.scenes = [plan.scenes[0]];
    plan.endCard.seconds = 1.5;
    const errors = errorsOf(validatePlan(plan)).map((e) => e.message);
    expect(errors.join(" | ")).toContain("needs at least 2 scenes");
    expect(errors.join(" | ")).toContain("under the 8 s a demo-reel needs");
  });

  it("rejects a demo-reel that is not 9:16", () => {
    const plan = clone();
    plan.output.aspect = "16:9";
    expectError(validatePlan(plan), "output.aspect", 'v1 allows only "9:16"');
  });

  it("rejects a store-preview with an end card", () => {
    const plan = storePreview();
    plan.endCard = { headline: "Sample app", cta: "Try it free", seconds: 1.5 };
    plan.scenes[0].end = 5; // keep the total inside 15 to 30 s
    plan.scenes[2].end = 16.3;
    expectError(validatePlan(plan), "endCard", "must not have an end card");
  });

  it("rejects a store-preview zoom scale above 1.5", () => {
    const plan = storePreview();
    plan.scenes[1].zooms[0].scale = 1.8;
    expectError(validatePlan(plan), "scenes[1].zooms[0].scale", "1.8 is above 1.5");
  });

  it("rejects a store-preview outside 15 to 30 s", () => {
    const plan = storePreview();
    plan.scenes[0].end = 2;
    expectError(validatePlan(plan), "scenes", "outside the 15 to 30 s");
  });

  it("rejects step captions when no scene has a caption", () => {
    const plan = clone();
    for (const scene of plan.scenes) delete scene.caption;
    expectError(validatePlan(plan), "captions.mode", "no scene has a caption");
  });

  it("rejects speech captions without a transcript", () => {
    const plan = clone();
    plan.captions = { mode: "speech" };
    expectError(validatePlan(plan), "captions.transcript", "is required");
  });

  it("rejects duplicate scene ids", () => {
    const plan = clone();
    plan.scenes[1].id = "s1";
    expectError(validatePlan(plan), "scenes[1].id", '"s1" is already used by scenes[0]');
  });

  it("rejects a hook that is too long or has too many words", () => {
    const plan = clone();
    plan.hook.text = "one two three four five six seven eight nine";
    expectError(validatePlan(plan), "hook.text", "has 9 words; the limit is 8");
    plan.hook.text = "a".repeat(49);
    expectError(validatePlan(plan), "hook.text", "has 49 characters; the limit is 48");
    plan.hook.text = "two\nlines";
    expectError(validatePlan(plan), "hook.text", "line breaks");
  });

  it("rejects a relative source path", () => {
    const plan = clone();
    plan.sources.rec1.path = "rec.mp4";
    expectError(validatePlan(plan), "sources.rec1.path", "is not an absolute path");
  });

  it("rejects a wrong type and a missing key in words", () => {
    const plan = clone();
    plan.output.maxSeconds = "30";
    delete plan.audio;
    const result = validatePlan(plan);
    expectError(result, "output.maxSeconds", 'expected number but got "30"');
    expectError(result, "audio", "is required");
  });

  it("rejects end card text over the limits", () => {
    const plan = clone();
    plan.endCard.cta = "x".repeat(33);
    expectError(validatePlan(plan), "endCard.cta", "the limit is 32");
  });

  it("reports several errors at once", () => {
    const plan = clone();
    plan.version = 3;
    plan.scenes[0].colour = 1;
    expect(errorsOf(validatePlan(plan)).length).toBeGreaterThanOrEqual(2);
  });
});

describe("invalid brands", () => {
  it("rejects a font that is not in the list", () => {
    const brand = cloneBrand();
    brand.fonts.display = "Comic Sans";
    const result = validateBrand(brand);
    expectError(result, "fonts.display", '"Comic Sans" is not allowed');
    expectError(result, "fonts.display", "Inter Tight");
  });

  it("rejects contrast below 4.5:1 and names both colours", () => {
    const brand = cloneBrand();
    brand.colors.background = "#888888";
    brand.colors.text = "#777777";
    const result = validateBrand(brand);
    expectError(result, "colors.text", "#777777");
    expectError(result, "colors.text", "#888888");
    expectError(result, "colors.text", "at least 4.5:1 is required");
  });

  it("accepts contrast just above 4.5:1", () => {
    const brand = cloneBrand();
    brand.colors.background = "#FFFFFF";
    brand.colors.text = "#767676"; // 4.54:1
    expect(validateBrand(brand).ok).toBe(true);
    brand.colors.text = "#777777"; // 4.48:1
    expect(validateBrand(brand).ok).toBe(false);
  });

  it("rejects an unknown key and a bad version", () => {
    const brand = cloneBrand();
    brand.colour = "x";
    brand.version = 2;
    const result = validateBrand(brand);
    expectError(result, "colour", "unknown key");
    expectError(result, "version", "must be 1 but is 2");
  });

  it("rejects bad colours, urls, handles and paths", () => {
    const brand = cloneBrand();
    brand.colors.accent = "purple";
    brand.storeUrl = "http://example.com";
    brand.handle = "sampleapp";
    brand.icon = "icon.png";
    brand.logo = "/tmp/logo.gif";
    brand.name = "";
    brand.tagline = "t".repeat(61);
    const result = validateBrand(brand);
    expectError(result, "colors.accent", "is not a hex colour");
    expectError(result, "storeUrl", "is not an https URL");
    expectError(result, "handle", "must start with @");
    expectError(result, "icon", "is not an absolute path");
    expectError(result, "logo", "a .png or .svg file");
    expectError(result, "name", "is empty");
    expectError(result, "tagline", "the limit is 60");
  });

  it("does not require optional fields", () => {
    const brand = cloneBrand();
    for (const key of ["tagline", "storeUrl", "handle"]) delete brand[key];
    delete brand.colors.surface;
    expect(validateBrand(brand).ok).toBe(true);
  });
});

describe("finished length and timeline", () => {
  it("finishedSeconds on the example is 12.86", () => {
    const plan = validatePlan(examplePlan);
    if (!plan.ok) throw new Error("example should validate");
    expect(Math.abs(finishedSeconds(plan.value) - 12.86)).toBeLessThan(0.01);
  });

  it("timelineSpans puts scenes end to end, then the end card", () => {
    const plan = validatePlan(examplePlan);
    if (!plan.ok) throw new Error("example should validate");
    const spans = timelineSpans(plan.value);
    expect(spans.scenes[0]!.startSeconds).toBe(0);
    expect(spans.scenes[1]!.startSeconds).toBeCloseTo(3.6, 6);
    expect(spans.scenes[2]!.durationSeconds).toBeCloseTo(2.96, 6);
    expect(spans.endCard!.startSeconds).toBeCloseTo(10.36, 6);
    expect(spans.endCard!.startSeconds + spans.endCard!.durationSeconds).toBeCloseTo(finishedSeconds(plan.value), 6);
  });

  it("outputSize follows the aspect", () => {
    const out = (format: string, aspect: string) => ({ format, output: { aspect, fps: 30, maxSeconds: 30 } }) as any;
    expect(outputSize(out("demo-reel", "9:16"))).toEqual({ width: 1080, height: 1920 });
    expect(outputSize(out("walkthrough", "16:9"))).toEqual({ width: 1920, height: 1080 });
    expect(outputSize(out("walkthrough", "1:1"))).toEqual({ width: 1080, height: 1080 });
  });
});

describe("contrastRatio", () => {
  it("is 21 for black on white and 1 for equal colours", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#123456", "#123456")).toBeCloseTo(1, 5);
  });
});

describe("demo-reel: no first-scene zoom while the hook is on screen", () => {
  const messagesAt = (plan: Json, path: string) => {
    const result = validatePlan(plan);
    return result.ok ? [] : result.errors.filter((e) => e.path === path).map((e) => e.message);
  };

  it("passes a zoom whose zoom in starts as the hook ends", () => {
    // Scene 1 starts at 1, hook 2 s, zoom in 0.8 s: the earliest at is 3.8.
    const plan = clone();
    expect(plan.scenes[0].zooms[0].at).toBe(3.8);
    const result = validatePlan(plan);
    expect(result.ok ? [] : result.errors).toEqual([]);
  });

  it("fails an earlier zoom with the exact earliest time", () => {
    const plan = clone();
    plan.scenes[0].zooms[0].at = 3.7;
    expect(messagesAt(plan, "scenes[0].zooms[0].at")).toEqual([
      "3.7 zooms in while the hook is on screen; use 3.8 or later, or remove the zoom",
    ]);
  });

  it("gives the message for the old DayXero first scene", () => {
    const plan = clone();
    plan.scenes[0].start = 3.6;
    plan.scenes[0].end = 6.2;
    plan.scenes[0].zooms = [{ at: 5.2, hold: 0.8, rect: { x: 0.08, y: 0.56, w: 0.84, h: 0.14 }, scale: 1.6 }];
    expect(messagesAt(plan, "scenes[0].zooms[0].at")).toEqual([
      "5.2 zooms in while the hook is on screen; use 6.4 or later, or remove the zoom",
    ]);
  });

  it("counts output seconds at a speed above 1", () => {
    // Speed 1.5: the earliest at is 1 + 1.5 * (2 + 0.8) = 5.2 source seconds.
    const plan = clone();
    plan.scenes[0].end = 7;
    plan.scenes[0].speed = 1.5;
    plan.scenes[0].zooms[0] = { ...plan.scenes[0].zooms[0], at: 5.2, hold: 0.8 };
    expect(messagesAt(plan, "scenes[0].zooms[0].at")).toEqual([]);
    plan.scenes[0].zooms[0].at = 5.1;
    expect(messagesAt(plan, "scenes[0].zooms[0].at")).toEqual([
      "5.1 zooms in while the hook is on screen; use 5.2 or later, or remove the zoom",
    ]);
  });

  it("follows the hook length and leaves later scenes and other formats alone", () => {
    const plan = clone();
    plan.hook.holdSeconds = 2.5;
    expect(messagesAt(plan, "scenes[0].zooms[0].at")).toEqual([
      "3.8 zooms in while the hook is on screen; use 4.3 or later, or remove the zoom",
    ]);
    const later = clone();
    later.scenes[1].zooms[0].at = later.scenes[1].start; // a zoom at the very start of scene 2 is fine
    expect(validatePlan(later).ok).toBe(true);
    const teaser = clone();
    teaser.format = "launch-teaser";
    delete teaser.hook;
    teaser.scenes[0].zooms[0].at = 1.2;
    expect(messagesAt(teaser, "scenes[0].zooms[0].at")).toEqual([]);
  });
});
