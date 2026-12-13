// Camera for zoom and pan. Pure functions: no React, no Remotion imports of its own.
// All times here are scene-local OUTPUT seconds: t = (sourceTime - start) / speed.
// Move durations and curves come from motion.ts and do not stretch with scene speed.
import { PAN_JOIN_GAP_SECONDS, curve, durationSeconds } from "../motion";
import type { CurveName } from "../motion";
import type { Scene } from "../schema";

export interface CameraState {
  /** 1 or more. */
  readonly scale: number;
  /** Source point (0..1) shown at the centre of the viewport. */
  readonly cx: number;
  readonly cy: number;
}

export type SegmentKind = "rest" | "in" | "hold" | "out" | "pan";

export interface CameraSegment {
  readonly from: number;
  readonly to: number;
  readonly kind: SegmentKind;
  readonly fromState: CameraState;
  /** Where the move is heading. If the segment was cut short, the camera never gets here. */
  readonly toState: CameraState;
  /** Easing curve for moves; null for rest and hold. */
  readonly curve: CurveName | null;
  /**
   * When the full move ends. Equals `to` unless the move was cut short by the end of the
   * scene or by the next zoom starting (rule 5). Progress is measured against this.
   */
  readonly moveEnd: number;
}

export interface CameraTimeline {
  /** Scene length L in output seconds. */
  readonly duration: number;
  readonly segments: readonly CameraSegment[];
  /** Present (false) only when built with `clampToFrame: false`; cameraAt then leaves centres unclamped. */
  readonly clampToFrame?: false;
}

/** The parts of a scene the camera reads. A parsed plan Scene fits. */
export type CameraScene = Pick<Scene, "start" | "end" | "speed"> & {
  readonly zooms?: ReadonlyArray<{
    readonly at: number;
    readonly hold: number;
    readonly rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
    readonly scale: number;
  }>;
};

/** One zoom as the camera reads it. */
export type CameraZoom = NonNullable<CameraScene["zooms"]>[number];

/**
 * Options for cameras whose viewport is not the source frame (for example a camera that moves a
 * whole phone layer on the canvas). Omitted, the camera behaves exactly as before.
 */
export interface CameraOptions {
  /** Camera state for a zoom. Default: the rect fits the viewport and the viewport stays in the frame. */
  readonly target?: (zoom: CameraZoom) => CameraState;
  /** Keep the viewport inside the frame while moving. Default true. */
  readonly clampToFrame?: boolean;
}

/** Move durations in output seconds. Defaults come from motion.ts. */
export interface CameraDurations {
  readonly zoomIn: number;
  readonly zoomOut: number;
  readonly pan: number;
}

export const REST_STATE: CameraState = Object.freeze({ scale: 1, cx: 0.5, cy: 0.5 });

const EPS = 1e-9;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function defaultDurations(): CameraDurations {
  return {
    zoomIn: durationSeconds("zoomIn"),
    zoomOut: durationSeconds("zoomOut"),
    pan: durationSeconds("pan"),
  };
}

/** Keep the viewport inside the frame for this scale. */
function clampCentre(scale: number, cx: number, cy: number): CameraState {
  const half = 0.5 / scale;
  return Object.freeze({
    scale,
    cx: clamp(cx, half, 1 - half),
    cy: clamp(cy, half, 1 - half),
  });
}

/** Camera state for a zoom: the rect stays fully visible and the viewport stays in the frame. */
function targetFor(zoom: NonNullable<CameraScene["zooms"]>[number]): CameraState {
  const { x, y, w, h } = zoom.rect;
  const scale = Math.max(1, Math.min(zoom.scale, 1 / Math.max(w, h)));
  return clampCentre(scale, x + w / 2, y + h / 2);
}

/** Scale geometrically, centre linearly, then re-clamp the centre. k is eased progress. */
function interpolate(a: CameraState, b: CameraState, k: number, clampFrame = true): CameraState {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const scale = a.scale * Math.pow(b.scale / a.scale, k);
  const cx = a.cx + (b.cx - a.cx) * k;
  const cy = a.cy + (b.cy - a.cy) * k;
  return clampFrame ? clampCentre(scale, cx, cy) : Object.freeze({ scale, cx, cy });
}

const easers: Record<CurveName, (t: number) => number> = {
  enter: curve("enter"),
  pan: curve("pan"),
  exit: curve("exit"),
};

function segmentStateAt(seg: CameraSegment, t: number, clampFrame = true): CameraState {
  if (seg.curve === null) return seg.fromState;
  const span = seg.moveEnd - seg.from;
  if (span <= 0) return seg.toState;
  const progress = clamp((t - seg.from) / span, 0, 1);
  return interpolate(seg.fromState, seg.toState, clamp(easers[seg.curve](progress), 0, 1), clampFrame);
}

/**
 * Build the camera timeline for one scene. Segments cover 0..L with no gaps or overlaps.
 * `durations` exists so tests can exercise rule 5, which the real durations never trigger;
 * production callers omit it.
 */
export function buildSceneCamera(
  scene: CameraScene,
  durations: CameraDurations = defaultDurations(),
  options: CameraOptions = {},
): CameraTimeline {
  const clampFrame = options.clampToFrame !== false;
  const targetOf = options.target ?? targetFor;
  const L = Math.max(0, (scene.end - scene.start) / scene.speed);
  const zooms = scene.zooms ?? [];
  const segments: CameraSegment[] = [];
  let cursor = 0;
  let state: CameraState = REST_STATE;

  /** Add a segment from the cursor. `moveEnd` is when the full move ends; `cutAt` ends it early. */
  const push = (
    kind: SegmentKind,
    moveEnd: number,
    toState: CameraState,
    curveName: CurveName | null,
    cutAt: number = moveEnd,
  ) => {
    const to = Math.min(moveEnd, cutAt, L);
    if (to - cursor <= EPS) return;
    const seg: CameraSegment = Object.freeze({
      from: cursor,
      to,
      kind,
      fromState: state,
      toState,
      curve: curveName,
      moveEnd: curveName === null ? to : moveEnd,
    });
    segments.push(seg);
    // After a cut-short move the camera is wherever it had got to.
    state = to >= moveEnd - EPS ? toState : segmentStateAt(seg, to, clampFrame);
    cursor = to;
  };

  let outPending = false; // a zoom out (rule 3) that has not been laid down yet
  let arrived = false; // a pan already brought the camera to the current zoom's target

  zooms.forEach((zoom, i) => {
    const a = (zoom.at - scene.start) / scene.speed;
    const e = a + zoom.hold / scene.speed;
    const target = targetOf(zoom);

    if (!arrived) {
      const inStart = Math.max(0, a - durations.zoomIn);
      if (outPending) {
        // Rule 5: the zoom out runs until this zoom in begins (or finishes first, then rest).
        push("out", cursor + durations.zoomOut, REST_STATE, "enter", inStart);
        outPending = false;
      }
      push("rest", inStart, REST_STATE, null);
      push("in", a, target, "enter");
    }
    arrived = false;
    state = target;

    const next = zooms[i + 1];
    const aNext = next ? (next.at - scene.start) / scene.speed : Infinity;
    if (next && aNext - e < PAN_JOIN_GAP_SECONDS) {
      // Rule 4: no zoom out. Hold, then pan so that the move arrives at aNext. The pan may start
      // during the hold (p >= a); if aNext - a is shorter than the pan, the pan is shortened.
      const nextTarget = targetOf(next);
      push("hold", Math.max(a, aNext - durations.pan), target, null);
      state = target;
      push("pan", aNext, nextTarget, "pan");
      arrived = true;
    } else {
      push("hold", e, target, null);
      outPending = true;
    }
  });

  if (outPending) push("out", cursor + durations.zoomOut, REST_STATE, "enter");
  push("rest", L, REST_STATE, null);
  if (segments.length === 0) {
    segments.push(
      Object.freeze({ from: 0, to: L, kind: "rest" as const, fromState: REST_STATE, toState: REST_STATE, curve: null, moveEnd: L }),
    );
  }
  // Absorb any float dust so the last segment ends exactly at L.
  const last = segments[segments.length - 1] as CameraSegment;
  if (last.to !== L) segments[segments.length - 1] = Object.freeze({ ...last, to: L, moveEnd: last.curve === null ? L : last.moveEnd });

  const frozen = Object.freeze(segments);
  return Object.freeze(clampFrame ? { duration: L, segments: frozen } : { duration: L, segments: frozen, clampToFrame: false as const });
}

function segmentAt(timeline: CameraTimeline, t: number): CameraSegment {
  const segs = timeline.segments;
  const time = clamp(t, 0, timeline.duration);
  for (const seg of segs) {
    if (time < seg.to) return seg;
  }
  return segs[segs.length - 1] as CameraSegment;
}

/** Camera state at output time t, clamped to 0..L. */
export function cameraAt(timeline: CameraTimeline, t: number): CameraState {
  const time = clamp(t, 0, timeline.duration);
  return segmentStateAt(segmentAt(timeline, time), time, timeline.clampToFrame !== false);
}

/** True inside in, out and pan segments. */
export function isCameraMoving(timeline: CameraTimeline, t: number): boolean {
  const kind = segmentAt(timeline, t).kind;
  return kind === "in" || kind === "out" || kind === "pan";
}

/** Output times where an `in` segment begins (for sound cues). */
export function zoomInStarts(timeline: CameraTimeline): number[] {
  return timeline.segments.filter((s) => s.kind === "in").map((s) => s.from);
}

export interface CameraTransform {
  readonly scale: number;
  readonly translateX: number;
  readonly translateY: number;
}

/**
 * Pixels for `translate(translateX px, translateY px) scale(scale)` with transform-origin center,
 * so that source point (cx, cy) lands on the centre of the box.
 */
export function cameraTransform(state: CameraState, boxWidth: number, boxHeight: number): CameraTransform {
  return {
    scale: state.scale,
    translateX: (0.5 - state.cx) * boxWidth * state.scale,
    translateY: (0.5 - state.cy) * boxHeight * state.scale,
  };
}
