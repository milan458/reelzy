import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { REST_STATE, buildSceneCamera, cameraAt } from "../camera/camera";
import { DEFAULT_PLANS } from "../defaults";
import {
  STATUS_BAR_CROP,
  UNSUPPORTED_SOURCE_MESSAGE,
  ZOOM_FOCUS,
  applyTransform,
  captionSpans,
  cutSettleScale,
  demoReelTimeline,
  firstUnsupportedSource,
  isSupportedSource,
  mapRectThroughCrop,
  mappedZooms,
  notStagedLine,
  phoneLayerTransform,
  phoneZoomTarget,
  restPoint,
  soundResolver,
  sourceLayout,
  statusBarCrop,
} from "../formats/demo-reel-timeline";
import { soundCues } from "../parts/sound";
import { validatePlan } from "../schema";
import type { Plan } from "../schema";

const FPS = 30;
const phone = { kind: "screen", width: 1206, height: 2622 } as const;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const parse = (raw: unknown): Plan => {
  const r = validatePlan(raw);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
};

describe("status bar crop by shape", () => {
  it("is on for a portrait phone screen recording, including exactly 1.9 x", () => {
    expect(statusBarCrop(phone)).toBe(STATUS_BAR_CROP);
    expect(STATUS_BAR_CROP).toBeCloseTo(186 / 2622, 12);
    expect(statusBarCrop({ kind: "screen", width: 1000, height: 1900 })).toBe(STATUS_BAR_CROP);
  });
  it("is off for shorter screens, cameras and images", () => {
    expect(statusBarCrop({ kind: "screen", width: 1080, height: 1920 })).toBe(0);
    expect(statusBarCrop({ kind: "screen", width: 1920, height: 1080 })).toBe(0);
    expect(statusBarCrop({ kind: "camera", width: 1206, height: 2622 })).toBe(0);
    expect(statusBarCrop({ kind: "image", width: 1206, height: 2622 })).toBe(0);
  });
  it("only portrait phone screen recordings are supported", () => {
    expect(isSupportedSource(phone)).toBe(true);
    expect(isSupportedSource({ kind: "screen", width: 1080, height: 1920 })).toBe(false);
    expect(isSupportedSource({ kind: "camera", width: 1080, height: 2400 })).toBe(false);
    expect(() => sourceLayout({ kind: "screen", width: 1920, height: 1080 })).toThrow(UNSUPPORTED_SOURCE_MESSAGE);
    expect(UNSUPPORTED_SOURCE_MESSAGE).toBe("Only portrait phone recordings are supported in this version");
  });
  it("names the first unsupported source a scene uses, and ignores unused ones", () => {
    const plan = clone(DEFAULT_PLANS["demo-reel"]);
    expect(firstUnsupportedSource(plan)).toBeNull();
    plan.sources.wide = { path: "/tmp/wide.mp4", kind: "screen", width: 1920, height: 1080, duration: 10, hasAudio: false };
    expect(firstUnsupportedSource(plan)).toBeNull();
    plan.scenes[1]!.source = "wide";
    expect(firstUnsupportedSource(plan)).toBe("sources.wide");
  });
});

describe("rect mapping through the crop", () => {
  const c = STATUS_BAR_CROP;
  it("maps a rect below the band into the cropped picture", () => {
    const m = mapRectThroughCrop({ x: 0.1, y: 0.5, w: 0.4, h: 0.2 }, c);
    expect(m.x).toBe(0.1);
    expect(m.w).toBe(0.4);
    expect(m.y).toBeCloseTo((0.5 - c) / (1 - c), 12);
    expect(m.h).toBeCloseTo(0.2 / (1 - c), 12);
    // Same source pixels: y 1311 to 1835.4 of 2622 becomes y 1125 to 1649.4 of 2436.
    expect(m.y * 2436).toBeCloseTo(0.5 * 2622 - 186, 6);
    expect((m.y + m.h) * 2436).toBeCloseTo(0.7 * 2622 - 186, 6);
  });
  it("clips a rect that reaches into the cropped band", () => {
    const m = mapRectThroughCrop({ x: 0.2, y: 0.02, w: 0.3, h: 0.2 }, c);
    expect(m.y).toBe(0);
    expect(m.h).toBeCloseTo((0.22 - c) / (1 - c), 12);
    expect(m.x).toBe(0.2);
    expect(m.w).toBe(0.3);
  });
  it("is the identity with no crop", () => {
    expect(mapRectThroughCrop({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, 0)).toEqual({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 });
  });
});

describe("phone layout", () => {
  const layout = sourceLayout(phone);
  it("sizes the screen from the cropped height", () => {
    expect(layout.croppedHeight).toBeCloseTo(2436, 9);
    expect(layout.phone.screen.width).toBe(566);
    expect(layout.phone.screen.height / layout.phone.screen.width).toBeCloseTo(2436 / 1206, 9);
    expect(layout.phone.outer.top).toBe(470);
  });
  it("places the whole video so that the status bar sits above the screen", () => {
    expect(layout.video.width).toBe(566);
    expect(layout.video.height).toBeCloseTo((566 * 2622) / 1206, 9);
    expect(-layout.video.top / layout.video.height).toBeCloseTo(STATUS_BAR_CROP, 12);
    expect(layout.video.top + layout.video.height).toBeCloseTo(layout.phone.screen.height, 9);
  });
  it("leaves the phone untouched at rest", () => {
    const t = phoneLayerTransform(REST_STATE, 1, layout);
    expect(t.scale).toBe(1);
    expect(t.translateX).toBeCloseTo(0, 9);
    expect(t.translateY).toBeCloseTo(0, 9);
  });
  it("caps a zoom so that the rect stays on the canvas", () => {
    const wide = phoneZoomTarget({ at: 1, hold: 1, scale: 3.5, rect: { x: 0, y: 0.5, w: 1, h: 0.1 } }, layout);
    expect(wide.scale).toBeCloseTo(1080 / 566, 9);
    const tall = phoneZoomTarget({ at: 1, hold: 1, scale: 3.5, rect: { x: 0.4, y: 0.1, w: 0.1, h: 0.8 } }, layout);
    expect(tall.scale).toBeCloseTo((2 * (1135 - 470)) / (0.8 * layout.phone.screen.height), 9);
  });
});

describe("camera option clampToFrame: false", () => {
  const scene = { start: 0, end: 6, speed: 1, zooms: [{ at: 2, hold: 1, scale: 2, rect: { x: 0, y: 0, w: 0.2, h: 0.2 } }] };
  it("keeps the target centre the option gives, where the default clamps it", () => {
    const target = { scale: 2, cx: 0.05, cy: 0.05 };
    const free = buildSceneCamera(scene, undefined, { target: () => target, clampToFrame: false });
    expect(cameraAt(free, 2.5)).toEqual(target);
    const mid = cameraAt(free, 1.8);
    expect(mid.cx).toBeLessThan(0.5 / mid.scale);
    const clamped = buildSceneCamera(scene);
    expect(cameraAt(clamped, 2.5).cx).toBeCloseTo(0.25, 9);
  });
});

describe("cut settle", () => {
  it("never applies to the first scene", () => {
    expect(cutSettleScale(0, 0, FPS)).toBe(1);
  });
  it("scales 1.015 to 1 over 8 frames after a cut, never growing", () => {
    expect(cutSettleScale(1, 0, FPS)).toBeCloseTo(1.015, 12);
    expect(cutSettleScale(1, 8, FPS)).toBe(1);
    expect(cutSettleScale(1, 30, FPS)).toBe(1);
    let prev = Infinity;
    for (let f = 0; f <= 10; f++) {
      const s = cutSettleScale(2, f, FPS);
      expect(s).toBeLessThanOrEqual(prev);
      expect(s).toBeGreaterThanOrEqual(1);
      prev = s;
    }
  });
});

describe("captions", () => {
  const none = new Set<number>();
  it("delays the first scene's caption until the hook has gone plus captionIn", () => {
    const spans = captionSpans([{ id: "s1", caption: { text: "Hi" }, from: 0, durationInFrames: 100 }], 60, none, FPS);
    expect(spans).toEqual([{ sceneId: "s1", text: "Hi", from: 70, durationInFrames: 30 }]);
  });
  it("skips it when that leaves under 1 s", () => {
    expect(captionSpans([{ id: "s1", caption: { text: "Hi" }, from: 0, durationInFrames: 99 }], 60, none, FPS)).toEqual([]);
  });
  it("shows later captions for their scene's span", () => {
    const spans = captionSpans(
      [
        { id: "a", from: 0, durationInFrames: 90 },
        { id: "b", caption: { text: "B", emphasis: "B" }, from: 90, durationInFrames: 60 },
      ],
      60,
      none,
      FPS,
    );
    expect(spans).toEqual([{ sceneId: "b", text: "B", emphasis: "B", from: 90, durationInFrames: 60 }]);
  });
  it("never starts on a frame where something else starts entering", () => {
    const spans = captionSpans([{ id: "b", caption: { text: "B" }, from: 90, durationInFrames: 60 }], null, new Set([90, 91]), FPS);
    expect(spans[0]!.from).toBe(92);
    expect(spans[0]!.durationInFrames).toBe(58);
  });
  it("applies the rule to the default plan's first scene", () => {
    const plan = clone(DEFAULT_PLANS["demo-reel"]);
    const tl = demoReelTimeline(plan, FPS);
    expect(tl.captions[0]).toMatchObject({ sceneId: "s1", from: 70, durationInFrames: 38 });
    const short = clone(plan);
    short.scenes[0]!.end = 3.4; // 72 frames: 2 frames left after the hook
    short.scenes[0]!.zooms = [];
    const tl2 = demoReelTimeline(parse(short), FPS);
    expect(tl2.captions.map((c) => c.sceneId)).toEqual(["s2", "s3"]);
  });
  it("shows none in speech and none modes", () => {
    for (const mode of ["none", "speech"] as const) {
      const plan = clone(DEFAULT_PLANS["demo-reel"]);
      plan.captions = mode === "speech" ? { mode, transcript: "/tmp/t.json" } : { mode };
      const tl = demoReelTimeline(parse(plan), FPS);
      expect(tl.captions).toEqual([]);
      expect(tl.captionStartFrames).toEqual([]);
    }
  });
});

describe("sound files", () => {
  const url = (name: string) => `/static/${name}`;
  it("resolves the cue sounds to their committed files", () => {
    const resolve = soundResolver([], url);
    expect(resolve("whoosh")).toBe("/static/sounds/whoosh.wav");
    expect(resolve("pop")).toBe("/static/sounds/pop.wav");
  });
  it("resolves a music bed only when its file exists", () => {
    expect(soundResolver(["sounds/pop.wav"], url)("bed-01")).toBeNull();
    expect(soundResolver(["sounds/bed-01.wav"], url)("bed-01")).toBe("/static/sounds/bed-01.wav");
  });
});

it("words the not-staged line as briefed", () => {
  expect(notStagedLine("rec1")).toBe("Source rec1 is not staged: render with npm run reel");
});

// The DayXero test plan's timing, committed as a fixture (testdata/ itself is never committed).
const dayxeroFile = fileURLToPath(new URL("./fixtures/demo-reel-dayxero.plan.json", import.meta.url));
describe("DayXero plan timing (fixture)", () => {
  const plan = parse(JSON.parse(readFileSync(dayxeroFile, "utf8")));
  const tl = demoReelTimeline(plan, FPS);

  it("is 348 frames for 11.6 s", () => {
    expect(tl.totalFrames).toBe(348);
  });
  it("starts the scenes and the end card where the spans say", () => {
    expect(tl.scenes.map((s) => s.from)).toEqual([0, 78, 150, 204]);
    expect(tl.scenes.map((s) => s.durationInFrames)).toEqual([78, 72, 54, 69]);
    expect(tl.endCard).toMatchObject({ from: 273, durationInFrames: 75 });
  });
  it("plays footage by time: trimBefore is scene.start seconds in composition frames", () => {
    expect(tl.scenes.map((s) => s.trimBefore / FPS)).toEqual(plan.scenes.map((s) => s.start));
  });
  it("starts zooms, whooshes, captions and pops on the expected frames", () => {
    expect(tl.zoomInStartFrames).toEqual([96]);
    expect(tl.scenes.flatMap((s) => s.fullyInFrames)).toEqual([120]);
    expect(tl.captionStartFrames).toEqual([78, 150, 204]);
    const { cues } = soundCues({
      zoomInStartFrames: tl.zoomInStartFrames,
      captionStartFrames: tl.captionStartFrames,
      totalFrames: tl.totalFrames,
      fps: FPS,
      sounds: true,
      music: null,
    });
    expect(cues.filter((c) => c.id === "whoosh").map((c) => c.from)).toEqual([92]);
    expect(cues.filter((c) => c.id === "pop").map((c) => c.from)).toEqual([78, 150, 204]);
  });
  it("puts each zoom rect's centre at the focus point when fully in, with the whole rect visible", () => {
    let checked = 0;
    for (const scene of tl.scenes) {
      const layout = sourceLayout(plan.sources[scene.scene.source]!);
      mappedZooms(scene.scene, layout.crop).forEach((zoom, i) => {
        const local = scene.fullyInFrames[i]! - scene.from;
        const t = phoneLayerTransform(cameraAt(scene.camera, local / FPS), cutSettleScale(scene.index, local, FPS), layout);
        const a = applyTransform(t, restPoint(layout, zoom.rect.x, zoom.rect.y));
        const b = applyTransform(t, restPoint(layout, zoom.rect.x + zoom.rect.w, zoom.rect.y + zoom.rect.h));
        expect(Math.abs((a.x + b.x) / 2 - ZOOM_FOCUS.x)).toBeLessThan(1);
        expect(Math.abs((a.y + b.y) / 2 - ZOOM_FOCUS.y)).toBeLessThan(1);
        expect(ZOOM_FOCUS).toEqual({ x: 540, y: 1135 });
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(b.x).toBeLessThanOrEqual(1080);
        expect(a.y).toBeGreaterThanOrEqual(470);
        expect(b.y).toBeLessThanOrEqual(1920);
        // The zoom is really in: the plan's scale is reached.
        expect(t.scale).toBeCloseTo(plan.scenes[scene.index]!.zooms![i]!.scale, 9);
        checked += 1;
      });
    }
    expect(checked).toBe(1);
  });
  it("never starts two entries on the same frame (hook words, captions, end card)", () => {
    expect(tl.entryFrames).toEqual([0, 4, 8, 12, 16, 20, 24, 78, 150, 204, 273, 278, 283, 288]);
    expect(new Set(tl.entryFrames).size).toBe(tl.entryFrames.length);
  });
});
