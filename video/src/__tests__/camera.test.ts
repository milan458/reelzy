import { describe, expect, it } from "vitest";
import examplePlan from "../../../examples/demo-reel.plan.json";
import { buildSceneCamera, cameraAt, cameraTransform, isCameraMoving, zoomInStarts } from "../camera/camera";
import type { CameraScene, CameraState } from "../camera/camera";
import { curve, durationSeconds } from "../motion";
import { PlanSchema } from "../schema";

const IN = durationSeconds("zoomIn"); // 0.8
const OUT = durationSeconds("zoomOut"); // 0.6
const PAN = durationSeconds("pan"); // 2/3
const enter = curve("enter");
const panCurve = curve("pan");

type Zoom = NonNullable<CameraScene["zooms"]>[number];
const zoom = (at: number, hold: number, rect: Zoom["rect"], scale = 2): Zoom => ({ at, hold, rect, scale });
const scene = (start: number, end: number, speed: number, zooms: Zoom[]): CameraScene => ({ start, end, speed, zooms });

const close = (s: CameraState, e: CameraState) => {
  expect(s.scale).toBeCloseTo(e.scale, 6);
  expect(s.cx).toBeCloseTo(e.cx, 6);
  expect(s.cy).toBeCloseTo(e.cy, 6);
};
/** Reference implementation of rule 6, written independently of camera.ts. */
const mix = (a: CameraState, b: CameraState, k: number): CameraState => {
  const scale = a.scale * Math.pow(b.scale / a.scale, k);
  const half = 0.5 / scale;
  const c = (p: number, q: number) => Math.min(1 - half, Math.max(half, p + (q - p) * k));
  return { scale, cx: c(a.cx, b.cx), cy: c(a.cy, b.cy) };
};
const REST: CameraState = { scale: 1, cx: 0.5, cy: 0.5 };
// rect centre (0.65, 0.3), scale 2 (allowed: 1 / 0.3 = 3.33), centre inside [0.25, 0.75]
const RECT_A = { x: 0.5, y: 0.2, w: 0.3, h: 0.2 };
const TARGET_A: CameraState = { scale: 2, cx: 0.65, cy: 0.3 };
// rect centre (0.3, 0.6)
const RECT_B = { x: 0.2, y: 0.5, w: 0.2, h: 0.2 };
const TARGET_B: CameraState = { scale: 2, cx: 0.3, cy: 0.6 };

/** The state just before and just after every segment boundary agrees (no jumps). */
const expectContinuous = (tl: ReturnType<typeof buildSceneCamera>) => {
  const d = 1e-10; // the enter curve is steep at its start, so probe very close to the boundary
  tl.segments.forEach((seg, i) => {
    if (i === 0) return;
    close(cameraAt(tl, seg.from - d), cameraAt(tl, seg.from + d));
  });
};

const kinds = (s: CameraScene) => buildSceneCamera(s).segments.map((x) => x.kind);

describe("no zooms", () => {
  const tl = buildSceneCamera(scene(1, 6, 1, []));
  it("is one rest segment over 0..L", () => {
    expect(tl.duration).toBe(5);
    expect(tl.segments).toHaveLength(1);
    expect(tl.segments[0]).toMatchObject({ from: 0, to: 5, kind: "rest" });
  });
  it("rests everywhere, and clamps t", () => {
    for (const t of [-1, 0, 2.5, 5, 9]) close(cameraAt(tl, t), REST);
    expect(isCameraMoving(tl, 2)).toBe(false);
    expect(zoomInStarts(tl)).toEqual([]);
  });
  it("treats a missing zooms array like an empty one", () => {
    expect(buildSceneCamera({ start: 0, end: 2, speed: 1 }).segments).toHaveLength(1);
  });
});

describe("one zoom in the middle", () => {
  // start 2, speed 1: a = 4 - 2... at 6 -> a = 4, hold 2 -> e = 6. L = 10.
  const tl = buildSceneCamera(scene(2, 12, 1, [zoom(6, 2, RECT_A)]));
  it("has rest, in, hold, out, rest with exact boundaries", () => {
    expect(kinds(scene(2, 12, 1, [zoom(6, 2, RECT_A)]))).toEqual(["rest", "in", "hold", "out", "rest"]);
    const b = tl.segments.map((s) => [s.from, s.to]);
    expect(b[0]![0]).toBe(0);
    expect(b[0]![1]).toBeCloseTo(4 - IN, 9);
    expect(b[1]![1]).toBeCloseTo(4, 9);
    expect(b[2]![1]).toBeCloseTo(6, 9);
    expect(b[3]![1]).toBeCloseTo(6 + OUT, 9);
    expect(b[4]![1]).toBe(10);
  });
  it("is at rest before the move and at the target when it arrives", () => {
    close(cameraAt(tl, 0), REST);
    close(cameraAt(tl, 4 - IN), REST);
    close(cameraAt(tl, 4), TARGET_A);
  });
  it("applies the geometric scale rule with eased progress at mid zoom-in", () => {
    const k = enter(0.5);
    expect(k).toBeGreaterThan(0.5); // enter is front-loaded
    const s = cameraAt(tl, 4 - IN / 2);
    expect(s.scale).toBeCloseTo(Math.pow(2, k), 6);
    close(s, mix(REST, TARGET_A, k));
  });
  it("holds the target", () => {
    for (const t of [4, 5, 5.999]) close(cameraAt(tl, t), TARGET_A);
  });
  it("zooms out to rest with the enter curve and stays at rest", () => {
    close(cameraAt(tl, 6), TARGET_A);
    close(cameraAt(tl, 6 + OUT / 2), mix(TARGET_A, REST, enter(0.5)));
    close(cameraAt(tl, 6 + OUT), REST);
    close(cameraAt(tl, 8), REST);
    close(cameraAt(tl, 10), REST);
  });
  it("reports movement and sound-cue times", () => {
    expect(isCameraMoving(tl, 0)).toBe(false);
    expect(isCameraMoving(tl, 3.5)).toBe(true);
    expect(isCameraMoving(tl, 4)).toBe(false); // hold begins exactly when the move ends
    expect(isCameraMoving(tl, 5)).toBe(false);
    expect(isCameraMoving(tl, 6.3)).toBe(true);
    expect(isCameraMoving(tl, 7)).toBe(false);
    expect(zoomInStarts(tl)).toHaveLength(1);
    expect(zoomInStarts(tl)[0]).toBeCloseTo(4 - IN, 9);
  });
  it("is immutable", () => {
    expect(Object.isFrozen(tl)).toBe(true);
    expect(Object.isFrozen(tl.segments)).toBe(true);
    expect(Object.isFrozen(tl.segments[0])).toBe(true);
  });
});

describe("first zoom too early for a full zoom in", () => {
  // start 1, at 1.3 -> a = 0.3 < IN
  const s = scene(1, 6, 1, [zoom(1.3, 1, RECT_A)]);
  const tl = buildSceneCamera(s);
  it("starts at 0 and arrives exactly at a", () => {
    expect(kinds(s)).toEqual(["in", "hold", "out", "rest"]);
    expect(tl.segments[0]).toMatchObject({ from: 0, kind: "in" });
    expect(tl.segments[0]!.to).toBeCloseTo(0.3, 9);
    close(cameraAt(tl, 0.3), TARGET_A);
    expect(zoomInStarts(tl)).toEqual([0]);
  });
  it("eases over the shortened duration", () => {
    close(cameraAt(tl, 0.15), mix(REST, TARGET_A, enter(0.5)));
  });
  it("a zoom fully in at t = 0 has no in segment", () => {
    const z = buildSceneCamera(scene(1, 6, 1, [zoom(1, 1, RECT_A)]));
    expect(z.segments[0]!.kind).toBe("hold");
    close(cameraAt(z, 0), TARGET_A);
    expect(zoomInStarts(z)).toEqual([]);
  });
});

describe("scene ends during the zoom out", () => {
  // L = 5, a = 3, hold 1.9 -> e = 4.9; out would end at 5.5
  const s = scene(0, 5, 1, [zoom(3, 1.9, RECT_A)]);
  const tl = buildSceneCamera(s);
  it("cuts the out at L and leaves the camera where the move had got to", () => {
    expect(kinds(s)).toEqual(["rest", "in", "hold", "out"]);
    const last = tl.segments[tl.segments.length - 1]!;
    expect(last.to).toBe(5);
    const expected = mix(TARGET_A, REST, enter(0.1 / OUT));
    close(cameraAt(tl, 5), expected);
    expect(cameraAt(tl, 5).scale).toBeGreaterThan(1);
    expect(isCameraMoving(tl, 5)).toBe(true);
  });
  it("measures progress against the full move, not the cut one", () => {
    close(cameraAt(tl, 4.9 + 0.05), mix(TARGET_A, REST, enter(0.05 / OUT)));
  });
});

describe("two zooms closer than the join gap", () => {
  // a1 = 3, e1 = 4; a2 = 5 (gap 1 < 1.5). p = 5 - PAN.
  const s = scene(0, 12, 1, [zoom(3, 1, RECT_A), zoom(5, 1.5, RECT_B)]);
  const tl = buildSceneCamera(s);
  it("has no out between them, and a pan arriving at a_j", () => {
    expect(kinds(s)).toEqual(["rest", "in", "hold", "pan", "hold", "out", "rest"]);
    const pan = tl.segments[3]!;
    expect(pan.to).toBeCloseTo(5, 9);
    expect(pan.curve).toBe("pan");
    close(cameraAt(tl, 5), TARGET_B);
  });
  it("holds target i until p, then pans", () => {
    const p = 5 - PAN;
    const hold = tl.segments[2]!;
    expect(hold.from).toBeCloseTo(3, 9);
    expect(hold.to).toBeCloseTo(p, 9);
    expect(tl.segments[3]!.from).toBeCloseTo(p, 9);
    close(cameraAt(tl, p - 0.01), TARGET_A);
    close(cameraAt(tl, p), TARGET_A);
    close(cameraAt(tl, p + PAN / 2), mix(TARGET_A, TARGET_B, panCurve(0.5)));
    expect(isCameraMoving(tl, p + 0.1)).toBe(true);
  });
  it("only counts true zoom-ins as sound cues", () => {
    expect(zoomInStarts(tl)).toHaveLength(1);
  });
  it("shortens the pan when a_j - a_i is shorter than the pan, and still arrives at a_j", () => {
    // a1 = 3, a2 = 3.4: the pan runs 3..3.4 and is eased over that shortened length
    const t2 = buildSceneCamera(scene(0, 12, 1, [zoom(3, 1, RECT_A), zoom(3.4, 1, RECT_B)]));
    expect(t2.segments.map((x) => x.kind)).toEqual(["rest", "in", "pan", "hold", "out", "rest"]);
    const pan = t2.segments[2]!;
    expect(pan.from).toBeCloseTo(3, 9);
    expect(pan.to).toBeCloseTo(3.4, 9);
    expect(pan.moveEnd).toBeCloseTo(3.4, 9);
    close(cameraAt(t2, 3.2), mix(TARGET_A, TARGET_B, panCurve(0.5)));
    close(cameraAt(t2, 3.4), TARGET_B);
  });
  it("zero-gap case: the pan may start inside the first hold and the camera never jumps", () => {
    const zs = scene(0, 12, 1, [zoom(2, 1, RECT_A), zoom(3, 1, RECT_B)]);
    const t3 = buildSceneCamera(zs);
    expect(t3.segments.map((x) => x.kind)).toEqual(["rest", "in", "hold", "pan", "hold", "out", "rest"]);
    const p = 3 - PAN;
    expect(t3.segments[2]!.from).toBeCloseTo(2, 9);
    expect(t3.segments[2]!.to).toBeCloseTo(p, 9);
    expect(t3.segments[3]!.to).toBeCloseTo(3, 9);
    close(cameraAt(t3, 3), TARGET_B);
    expectContinuous(t3);
  });
  it("omits the hold when the pan starts right at a_i", () => {
    const t4 = buildSceneCamera(scene(0, 12, 1, [zoom(2, 1, RECT_A), zoom(2.5, 1, RECT_B)]));
    expect(t4.segments.map((x) => x.kind)).toEqual(["rest", "in", "pan", "hold", "out", "rest"]);
    expectContinuous(t4);
  });
});

describe("two zooms just beyond the join gap", () => {
  const gapScene = scene(0, 12, 1, [zoom(3, 1, RECT_A), zoom(5.55, 1, RECT_B)]); // gap 1.55
  it("zooms out and in again with the real durations (rule 5 does not trigger)", () => {
    const tl = buildSceneCamera(gapScene);
    expect(kinds(gapScene)).toEqual(["rest", "in", "hold", "out", "rest", "in", "hold", "out", "rest"]);
    const rest = tl.segments[4]!;
    expect(rest.from).toBeCloseTo(4 + OUT, 9);
    expect(rest.to).toBeCloseTo(5.55 - IN, 9);
    expect(zoomInStarts(tl)).toHaveLength(2);
  });
  it("rule 5: a zoom out still running when the zoom in starts is cut, and the zoom in starts from there", () => {
    // Only reachable with a longer zoom in than the real one, so durations are passed in.
    const tl = buildSceneCamera(gapScene, { zoomIn: 1.2, zoomOut: OUT, pan: PAN });
    expect(tl.segments.map((x) => x.kind)).toEqual(["rest", "in", "hold", "out", "in", "hold", "out", "rest"]);
    const out = tl.segments[3]!;
    const inn = tl.segments[4]!;
    const start = 5.55 - 1.2;
    expect(out.to).toBeCloseTo(start, 9);
    expect(out.moveEnd).toBeCloseTo(4 + OUT, 9);
    expect(inn.from).toBeCloseTo(start, 9);
    const mid = mix(TARGET_A, REST, enter((start - 4) / OUT));
    close(inn.fromState, mid);
    close(cameraAt(tl, start), mid);
    close(cameraAt(tl, 5.55), TARGET_B);
  });
});

describe("scene speed", () => {
  // start 0, end 20, speed 2: L = 10; at 8 -> a = 4; hold 4 -> h = 2, e = 6
  const s = scene(0, 20, 2, [zoom(8, 4, RECT_A)]);
  const tl = buildSceneCamera(s);
  it("halves a and h but not the move durations", () => {
    expect(tl.duration).toBe(10);
    const b = tl.segments.map((x) => [x.kind, x.from, x.to] as const);
    expect(b[1]![0]).toBe("in");
    expect(b[1]![1]).toBeCloseTo(4 - IN, 9);
    expect(b[1]![2]).toBeCloseTo(4, 9);
    expect(b[2]![0]).toBe("hold");
    expect(b[2]![2]).toBeCloseTo(6, 9);
    expect(b[3]![0]).toBe("out");
    expect(b[3]![2]).toBeCloseTo(6 + OUT, 9);
  });
});

describe("target scale and centre clamp", () => {
  const target = (rect: Zoom["rect"], scale: number) => {
    const tl = buildSceneCamera(scene(0, 10, 1, [zoom(4, 2, rect, scale)]));
    return cameraAt(tl, 5);
  };
  it("is capped so the whole rect stays visible", () => {
    const s = target({ x: 0.05, y: 0.45, w: 0.9, h: 0.1 }, 1.8);
    close(s, { scale: 1 / 0.9, cx: 0.5, cy: 0.5 });
  });
  it("uses the larger side of the rect", () => {
    expect(target({ x: 0.3, y: 0.1, w: 0.2, h: 0.8 }, 3).scale).toBeCloseTo(1.25, 6);
  });
  it("never goes below 1", () => {
    close(target({ x: 0, y: 0, w: 1, h: 1 }, 2), REST);
  });
  it("clamps the centre at the top-left corner", () => {
    close(target({ x: 0, y: 0, w: 0.2, h: 0.2 }, 2), { scale: 2, cx: 0.25, cy: 0.25 });
  });
  it("clamps the centre at the bottom-right corner", () => {
    close(target({ x: 0.8, y: 0.8, w: 0.2, h: 0.2 }, 2), { scale: 2, cx: 0.75, cy: 0.75 });
  });
  it("keeps the viewport inside the frame along the whole move", () => {
    const tl = buildSceneCamera(scene(0, 10, 1, [zoom(4, 2, { x: 0, y: 0, w: 0.2, h: 0.2 }, 2)]));
    for (let t = 0; t <= 10; t += 0.05) {
      const s = cameraAt(tl, t);
      expect(s.cx).toBeGreaterThanOrEqual(0.5 / s.scale - 1e-9);
      expect(s.cx).toBeLessThanOrEqual(1 - 0.5 / s.scale + 1e-9);
      expect(s.cy).toBeGreaterThanOrEqual(0.5 / s.scale - 1e-9);
      expect(s.cy).toBeLessThanOrEqual(1 - 0.5 / s.scale + 1e-9);
    }
  });
});

describe("segments cover 0..L with no gaps or overlaps", () => {
  const planScenes: CameraScene[] = PlanSchema.parse(examplePlan).scenes;
  const handWritten: CameraScene[] = [
    scene(0, 3, 1, []),
    scene(0, 0.8, 1, []),
    scene(0, 6, 1, [zoom(0, 1, RECT_A)]),
    scene(0, 6, 1, [zoom(5, 1, RECT_A)]),
    scene(0, 6, 3, [zoom(1, 1.5, RECT_A)]),
    scene(2, 12, 1.5, [zoom(3, 1, RECT_A), zoom(4.5, 1, RECT_B), zoom(6.1, 1, RECT_A)]),
    scene(0, 12, 1, [zoom(2, 1, RECT_A), zoom(4.5, 1, RECT_B), zoom(7.5, 1, RECT_A)]),
    scene(0, 12, 1, [zoom(3, 1, RECT_A), zoom(4, 1, RECT_B)]), // zero gap
    scene(0, 12, 1, [zoom(2, 1, RECT_A), zoom(3, 1, RECT_B)]), // pan starts inside the first hold
    scene(0, 12, 1, [zoom(3, 1, RECT_A), zoom(5.55, 1, RECT_B), zoom(7.1, 1, RECT_A)]),
  ];
  const all = [...planScenes, ...handWritten];

  it("includes the example plan's scenes", () => {
    expect(planScenes.length).toBeGreaterThan(0);
  });
  all.forEach((s, n) => {
    it(`scene ${n}`, () => {
      const tl = buildSceneCamera(s);
      const L = (s.end - s.start) / s.speed;
      expect(tl.duration).toBeCloseTo(L, 9);
      const segs = tl.segments;
      expect(segs[0]!.from).toBe(0);
      expect(segs[segs.length - 1]!.to).toBe(tl.duration);
      expectContinuous(tl);
      segs.forEach((seg, i) => {
        expect(seg.to).toBeGreaterThan(seg.from);
        if (i > 0) expect(seg.from).toBe(segs[i - 1]!.to);
        expect(seg.fromState.scale).toBeGreaterThanOrEqual(1);
        expect(seg.toState.scale).toBeGreaterThanOrEqual(1);
      });
      for (let t = 0; t <= L; t += L / 40) {
        const c = cameraAt(tl, t);
        expect(c.scale).toBeGreaterThanOrEqual(1 - 1e-9);
        expect(c.cx).toBeGreaterThanOrEqual(0.5 / c.scale - 1e-9);
        expect(c.cx).toBeLessThanOrEqual(1 - 0.5 / c.scale + 1e-9);
      }
    });
  });
  it("rests before the first move and after the last zoom out", () => {
    const tl = buildSceneCamera(handWritten[6]!);
    close(cameraAt(tl, 0), REST);
    close(cameraAt(tl, 12), REST);
  });
});

describe("cameraTransform", () => {
  it("is the identity at rest", () => {
    const tr = cameraTransform(REST, 400, 800);
    expect(tr.scale).toBe(1);
    expect(tr.translateX).toBeCloseTo(0, 9);
    expect(tr.translateY).toBeCloseTo(0, 9);
  });
  it("puts the source point (cx, cy) at the centre of the box", () => {
    const state = { scale: 2, cx: 0.65, cy: 0.3 };
    const tr = cameraTransform(state, 400, 800);
    expect(tr.scale).toBe(2);
    expect(tr.translateX).toBeCloseTo((0.5 - 0.65) * 400 * 2, 6); // -120
    expect(tr.translateY).toBeCloseTo((0.5 - 0.3) * 800 * 2, 6); // 320
    // Check with the CSS maths: box point -> translate + scale * (point - centre)
    const landX = tr.translateX + tr.scale * (0.65 * 400 - 200) + 200;
    const landY = tr.translateY + tr.scale * (0.3 * 800 - 400) + 400;
    expect(landX).toBeCloseTo(200, 6);
    expect(landY).toBeCloseTo(400, 6);
  });
});
