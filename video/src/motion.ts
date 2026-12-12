// Motion data from docs/look-sheet-demo-reel.md. Data only: no component decides
// its own timing. Durations are stored as frames at the look sheet's reference
// rate and converted with the composition's fps.
import { Easing } from "remotion";

/** The frame rate the look sheet's frame counts were written at. */
export const REFERENCE_FPS = 30;

export type CurveName = "enter" | "pan" | "exit";

/** The three named curves, as cubic-bezier control points [x1, y1, x2, y2]. */
export const CURVES: Record<CurveName, readonly [number, number, number, number]> = {
  enter: [0.16, 1, 0.3, 1],
  pan: [0.1, 0, 0.2, 1],
  exit: [0.4, 0, 1, 1],
};

/** Durations in frames at REFERENCE_FPS. Read them through durationFrames or durationSeconds. */
export const DURATIONS_AT_REFERENCE_FPS = {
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
  whooshLead: 4,
  musicFadeOut: 15,
} as const;

export type DurationName = keyof typeof DURATIONS_AT_REFERENCE_FPS;

/** Distances and scales from the look sheet (pixels or ratios, not times). */
export const MOTION_DISTANCES = {
  hookWordRisePx: 24,
  hookOutRisePx: 16,
  captionRisePx: 16,
  cutSettleFromScale: 1.015,
  endCardIconFromScale: 0.82,
} as const;

/** Two zooms closer than this (seconds) are joined by a pan instead of zooming out. */
export const PAN_JOIN_GAP_SECONDS = 1.5;

/** A longest-still-moving rule: something must change at least this often (seconds). */
export const MAX_STILL_SECONDS = 2;

/** Seconds to frames at the given fps. The one place this rounding is done. */
export function secondsToFrames(seconds: number, fps: number): number {
  return Math.round(seconds * fps);
}

/** A named duration in seconds. */
export function durationSeconds(name: DurationName): number {
  return DURATIONS_AT_REFERENCE_FPS[name] / REFERENCE_FPS;
}

/** A named duration in frames at the given fps. */
export function durationFrames(name: DurationName, fps: number): number {
  return secondsToFrames(durationSeconds(name), fps);
}

/** The Remotion easing function for a named curve. */
export function curve(name: CurveName): (t: number) => number {
  const [x1, y1, x2, y2] = CURVES[name];
  return Easing.bezier(x1, y1, x2, y2);
}
