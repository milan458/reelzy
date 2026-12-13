import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSceneCamera, cameraAt, isCameraMoving } from "../camera/camera";
import {
  MOTION_BLUR,
  blurSampleCount,
  buildPhoneCamera,
  cutSettleScale,
  demoReelTimeline,
  phoneLayerCopies,
  phoneLayerSamples,
  phoneLayerTransform,
  screenCornerTravel,
  shutterSampleTimes,
  sourceLayout,
} from "../formats/demo-reel-timeline";
import type { LayerTransform, PhoneLayerSample, SceneTiming } from "../formats/demo-reel-timeline";
import { validatePlan } from "../schema";
import type { Plan } from "../schema";

const FPS = 30;
const phone = { kind: "screen", width: 1206, height: 2622 } as const;
const layout = sourceLayout(phone);

const parse = (raw: unknown): Plan => {
  const r = validatePlan(raw);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
};

const dayxeroFile = fileURLToPath(new URL("./fixtures/demo-reel-dayxero.plan.json", import.meta.url));
const plan = parse(JSON.parse(readFileSync(dayxeroFile, "utf8")));
const tl = demoReelTimeline(plan, FPS);

/** The scene that holds a global frame, and the frame's scene-local number. */
function at(globalFrame: number): { scene: SceneTiming; local: number } {
  const scene = tl.scenes.find((s) => globalFrame >= s.from && globalFrame < s.from + s.durationInFrames);
  if (!scene) throw new Error(`no scene at ${globalFrame}`);
  return { scene, local: globalFrame - scene.from };
}

/** The frame's own transform, computed the way the template did before blur existed. */
function ownTransform(scene: Pick<SceneTiming, "index" | "camera">, local: number): LayerTransform {
  return phoneLayerTransform(cameraAt(scene.camera, local / FPS), cutSettleScale(scene.index, local, FPS), layout);
}

const expectTransformClose = (a: LayerTransform, b: LayerTransform) => {
  expect(a.scale).toBeCloseTo(b.scale, 9);
  expect(a.translateX).toBeCloseTo(b.translateX, 9);
  expect(a.translateY).toBeCloseTo(b.translateY, 9);
};

/** Corner travel from the first to the last sample. */
const travelOf = (s: PhoneLayerSample[]) => screenCornerTravel(s[0]!.transform, s[s.length - 1]!.transform, layout);

/** Largest corner move between neighbouring samples. */
const largestStep = (s: PhoneLayerSample[]) =>
  Math.max(...s.slice(1).map((x, k) => screenCornerTravel(s[k]!.transform, x.transform, layout)));

// DayXero: the zoom in of scene s2 starts at global 96 (camera still at rest on that frame, so the
// first frame that moves is 97), is fully in at 120, holds until 144 and zooms out over 145..149.
const ZOOM_IN_START = 96;
const FIRST_ZOOM_IN_MOVE = 97;
const MID_ZOOM_IN = 108;
const MID_HOLD = 132;
const FIRST_ZOOM_OUT_MOVE = 145;
const MID_ZOOM_OUT = 147;

/** Every DayXero frame, as scene and local frame. */
const allFrames = tl.scenes.flatMap((scene) => Array.from({ length: scene.durationInFrames }, (_, local) => ({ scene, local })));

describe("motion blur settings", () => {
  it("are as briefed", () => {
    expect(MOTION_BLUR).toEqual({ maxStepPx: 3, minSamples: 4, maxSamples: 24, shutterFrames: 0.5, minTravelPx: 1 });
  });
  it("the DayXero frames used below are where the plan puts them", () => {
    expect(tl.zoomInStartFrames).toEqual([ZOOM_IN_START]);
    const { scene, local } = at(ZOOM_IN_START);
    expect(cameraAt(scene.camera, local / FPS).scale).toBeCloseTo(1, 9);
    expect(isCameraMoving(scene.camera, at(MID_ZOOM_IN).local / FPS)).toBe(true);
    expect(isCameraMoving(scene.camera, at(MID_HOLD).local / FPS)).toBe(false);
    expect(scene.camera.segments.find((s) => s.kind === "out")).toBeDefined();
    expect(isCameraMoving(scene.camera, at(MID_ZOOM_OUT).local / FPS)).toBe(true);
  });
});

describe("one sample when not blurring", () => {
  const cases: [string, number][] = [
    ["a rest frame", 20],
    ["a hold frame", MID_HOLD],
    ["a frame during the cut settle", 81],
    ["the zoom-in start frame, where the camera has not moved yet", ZOOM_IN_START],
  ];
  for (const [name, frame] of cases) {
    it(`${name} (global ${frame})`, () => {
      const { scene, local } = at(frame);
      const samples = phoneLayerSamples(scene, local, FPS, layout);
      expect(samples).toHaveLength(1);
      expect(samples[0]!.opacity).toBe(1);
      expect(samples[0]!.transform).toEqual(ownTransform(scene, local));
    });
  }
  it("the cut-settle frame really is settling", () => {
    const { scene, local } = at(81);
    expect(scene.index).toBe(1);
    expect(cutSettleScale(scene.index, local, FPS)).toBeGreaterThan(1);
  });
});

describe("samples during zoom frames", () => {
  const cases: [string, number][] = [
    ["the first frame of the zoom-in that moves", FIRST_ZOOM_IN_MOVE],
    ["a mid zoom-in frame", MID_ZOOM_IN],
    ["the first frame of the zoom-out that moves", FIRST_ZOOM_OUT_MOVE],
    ["a mid zoom-out frame", MID_ZOOM_OUT],
  ];
  for (const [name, frame] of cases) {
    it(`${name} (global ${frame})`, () => {
      const { scene, local } = at(frame);
      const samples = phoneLayerSamples(scene, local, FPS, layout);
      const n = samples.length;
      expect(n).toBeGreaterThan(1);
      expectTransformClose(samples[n - 1]!.transform, ownTransform(scene, local));
      const scales = samples.map((s) => s.transform.scale);
      const steps = scales.slice(1).map((s, i) => s - scales[i]!);
      const zoomingIn = scales[n - 1]! > scales[0]!;
      for (const d of steps) {
        if (zoomingIn) expect(d).toBeGreaterThanOrEqual(0);
        else expect(d).toBeLessThanOrEqual(0);
      }
      expect(zoomingIn).toBe(frame < 120);
    });
  }
  it("the first sample is the camera half a frame earlier", () => {
    const { scene, local } = at(MID_ZOOM_IN);
    const first = phoneLayerSamples(scene, local, FPS, layout)[0]!;
    const expected = phoneLayerTransform(cameraAt(scene.camera, (local - 0.5) / FPS), 1, layout);
    expectTransformClose(first.transform, expected);
  });
});

describe("sample count follows travel", () => {
  it("is clamp(ceil(travel / 3) + 1, 4, 24)", () => {
    expect(blurSampleCount(1)).toBe(4);
    expect(blurSampleCount(9)).toBe(4);
    expect(blurSampleCount(9.01)).toBe(5);
    expect(blurSampleCount(57.88)).toBe(21);
    expect(blurSampleCount(69)).toBe(24);
    expect(blurSampleCount(500)).toBe(24);
  });
  it("gives 21 on frame 97, 4 on frame 108 and 24 on frame 145", () => {
    const n = (frame: number) => {
      const { scene, local } = at(frame);
      return phoneLayerSamples(scene, local, FPS, layout).length;
    };
    expect(n(97)).toBe(21);
    expect(n(108)).toBe(4);
    expect(n(145)).toBe(24);
  });
  it("stays within 4 to 24 on every blurred DayXero frame, and uses the briefed formula", () => {
    let blurred = 0;
    for (const { scene, local } of allFrames) {
      const s = phoneLayerSamples(scene, local, FPS, layout);
      if (s.length === 1) continue;
      blurred += 1;
      expect(s.length).toBeGreaterThanOrEqual(4);
      expect(s.length).toBeLessThanOrEqual(24);
      expect(s.length).toBe(blurSampleCount(travelOf(s)));
    }
    expect(blurred).toBe(21); // frames 97..112 and 145..149
  });
  it("whenever n < 24, the even spacing step (travel / (n - 1)) is at most 3 px", () => {
    for (const { scene, local } of allFrames) {
      const s = phoneLayerSamples(scene, local, FPS, layout);
      if (s.length === 1 || s.length >= 24) continue;
      expect(travelOf(s) / (s.length - 1)).toBeLessThanOrEqual(MOTION_BLUR.maxStepPx);
    }
  });
  it("whenever n < 24, the largest step between neighbouring samples stays under 3.4 px (eased curve, even times)", () => {
    // Times are spread evenly but the camera is eased, so steps inside one window are not equal.
    // On DayXero the largest is 3.37 px (frame 146); see the hand-in.
    for (const { scene, local } of allFrames) {
      const s = phoneLayerSamples(scene, local, FPS, layout);
      if (s.length === 1 || s.length >= 24) continue;
      expect(largestStep(s)).toBeLessThan(3.4);
    }
  });
});

const BLURRED_FRAMES = [FIRST_ZOOM_IN_MOVE, 98, 99, MID_ZOOM_IN, FIRST_ZOOM_OUT_MOVE, 146, MID_ZOOM_OUT];

describe("equal weights", () => {
  it("opacities are 1, 1/2, ..., 1/n in draw order", () => {
    for (const frame of BLURRED_FRAMES) {
      const { scene, local } = at(frame);
      const op = phoneLayerSamples(scene, local, FPS, layout).map((s) => s.opacity);
      expect(op.length).toBeGreaterThan(1);
      op.forEach((o, i) => expect(o).toBe(1 / (i + 1)));
    }
  });
  it("every copy contributes 1/n under over compositing", () => {
    for (const frame of BLURRED_FRAMES) {
      const { scene, local } = at(frame);
      const op = phoneLayerSamples(scene, local, FPS, layout).map((s) => s.opacity);
      const n = op.length;
      op.forEach((o, i) => {
        let w = o;
        for (let j = i + 1; j < n; j += 1) w *= 1 - op[j]!;
        expect(Math.abs(w - 1 / n)).toBeLessThan(1e-9);
      });
    }
  });
});

describe("per-copy drawing props", () => {
  it("a frame without blur draws one copy with no opacity style, the shadow and the audio", () => {
    const { scene, local } = at(MID_HOLD);
    const copies = phoneLayerCopies(phoneLayerSamples(scene, local, FPS, layout));
    expect(copies).toEqual([{ key: 0, transform: ownTransform(scene, local), opacity: null, shadow: true, audio: true }]);
  });
  it("on a blurred frame only copy 0 has the shadow and the audio; copy 0 is opaque and keeps key 0", () => {
    for (const frame of BLURRED_FRAMES) {
      const { scene, local } = at(frame);
      const samples = phoneLayerSamples(scene, local, FPS, layout);
      const copies = phoneLayerCopies(samples);
      expect(copies.map((c) => c.key)).toEqual(samples.map((_, i) => i));
      expect(copies.map((c) => c.shadow)).toEqual(samples.map((_, i) => i === 0));
      expect(copies.map((c) => c.audio)).toEqual(samples.map((_, i) => i === 0));
      expect(copies[0]!.opacity).toBe(1);
      expect(copies.map((c) => c.opacity)).toEqual(samples.map((s) => s.opacity));
      expect(copies.map((c) => c.transform)).toEqual(samples.map((s) => s.transform));
    }
  });
});

describe("shutter window", () => {
  it("spreads the times evenly over half a frame, both ends included", () => {
    const times = shutterSampleTimes(10, FPS, 8);
    expect(times).toHaveLength(8);
    expect(times[0]).toBeCloseTo(9.5 / FPS, 12);
    expect(times[7]).toBe(10 / FPS);
    times.slice(1).forEach((t, i) => expect(t - times[i]!).toBeCloseTo(0.5 / FPS / 7, 12));
  });
  it("never samples negative times for a window that starts before frame 0", () => {
    expect(shutterSampleTimes(0, FPS, 24).every((t) => t >= 0)).toBe(true);
    expect(shutterSampleTimes(0.25, FPS, 24).every((t) => t >= 0)).toBe(true);
    expect(shutterSampleTimes(0.25, FPS, 24)[0]).toBe(0);
  });
  it("a zoom-in that starts at time 0 gives one sample on frame 0 and blurs from frame 1", () => {
    // Zoom fully in at 0.8 s with a 0.8 s zoom-in: the in segment starts at time 0.
    const scene = { start: 0, end: 3, speed: 1, zooms: [{ at: 0.8, hold: 0.5, rect: { x: 0.2, y: 0.4, w: 0.5, h: 0.1 }, scale: 1.8 }] };
    const timing = { index: 0, camera: buildPhoneCamera(scene, layout) };
    expect(timing.camera.segments[0]!.kind).toBe("in");
    const f0 = phoneLayerSamples(timing, 0, FPS, layout);
    expect(f0).toHaveLength(1);
    expect(f0[0]!.transform).toEqual(ownTransform(timing, 0));
    expect(phoneLayerSamples(timing, 1, FPS, layout).length).toBeGreaterThan(1);
  });
});

describe("travel threshold", () => {
  it("measures the largest move of the screen's four corners", () => {
    const a: LayerTransform = { scale: 1, translateX: 0, translateY: 0 };
    expect(screenCornerTravel(a, a, layout)).toBe(0);
    expect(screenCornerTravel(a, { scale: 1, translateX: 3, translateY: 4 }, layout)).toBeCloseTo(5, 12);
    // Scaling about the origin moves the far corner the most.
    const s = layout.phone.screen;
    const far = Math.hypot(s.left + s.width, s.top + s.height);
    expect(screenCornerTravel(a, { scale: 1.01, translateX: 0, translateY: 0 }, layout)).toBeCloseTo(0.01 * far, 9);
  });
  it("a zoom too small to move any corner 1 px in half a frame returns one sample", () => {
    const tiny = buildSceneCamera(
      { start: 0, end: 3, speed: 1, zooms: [{ at: 1.5, hold: 0.5, rect: { x: 0, y: 0, w: 1, h: 1 }, scale: 1.0005 }] },
      undefined,
      { target: () => ({ scale: 1.0005, cx: 0.5, cy: 0.5 }), clampToFrame: false },
    );
    const timing = { index: 0, camera: tiny };
    const local = Math.round(0.75 * FPS) + 1; // early in the zoom-in, where it moves fastest
    expect(isCameraMoving(tiny, local / FPS)).toBe(true);
    const samples = phoneLayerSamples(timing, local, FPS, layout);
    expect(samples).toHaveLength(1);
    expect(samples[0]!.opacity).toBe(1);
    expect(samples[0]!.transform).toEqual(ownTransform(timing, local));
    // The same move made bigger does blur on that frame.
    const big = buildSceneCamera(
      { start: 0, end: 3, speed: 1, zooms: [{ at: 1.5, hold: 0.5, rect: { x: 0, y: 0, w: 1, h: 1 }, scale: 1.5 }] },
      undefined,
      { target: () => ({ scale: 1.5, cx: 0.5, cy: 0.5 }), clampToFrame: false },
    );
    expect(phoneLayerSamples({ index: 0, camera: big }, local, FPS, layout).length).toBeGreaterThan(1);
  });
});

describe("pan and cut settle", () => {
  it("a pan between two zooms blurs", () => {
    const scene = {
      start: 0,
      end: 4,
      speed: 1,
      zooms: [
        { at: 1, hold: 0.3, rect: { x: 0.05, y: 0.3, w: 0.4, h: 0.1 }, scale: 1.6 },
        { at: 2.2, hold: 0.5, rect: { x: 0.5, y: 0.7, w: 0.4, h: 0.1 }, scale: 1.6 },
      ],
    };
    const timing = { index: 0, camera: buildPhoneCamera(scene, layout) };
    const pan = timing.camera.segments.find((s) => s.kind === "pan")!;
    expect(pan).toBeDefined();
    const local = Math.round(((pan.from + pan.to) / 2) * FPS);
    const samples = phoneLayerSamples(timing, local, FPS, layout);
    expect(samples.length).toBeGreaterThan(1);
    expectTransformClose(samples[samples.length - 1]!.transform, ownTransform(timing, local));
  });
  it("every sample uses the frame's own cut-settle value; only the camera differs", () => {
    // A second scene (cut settle on) whose zoom-in starts at time 0.
    const scene = { start: 0, end: 3, speed: 1, zooms: [{ at: 0.8, hold: 0.5, rect: { x: 0.2, y: 0.4, w: 0.5, h: 0.1 }, scale: 1.8 }] };
    const timing = { index: 1, camera: buildPhoneCamera(scene, layout) };
    const local = 3;
    const settle = cutSettleScale(1, local, FPS);
    expect(settle).toBeGreaterThan(1);
    const samples = phoneLayerSamples(timing, local, FPS, layout);
    expect(samples.length).toBeGreaterThan(1);
    const times = shutterSampleTimes(local, FPS, samples.length);
    samples.forEach((s, k) => expectTransformClose(s.transform, phoneLayerTransform(cameraAt(timing.camera, times[k]!), settle, layout)));
  });
});
