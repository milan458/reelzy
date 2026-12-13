// Motion durations from docs/look-sheet-demo-reel.md, as plain data. No Remotion import, so the
// plan schema can use them; motion.ts re-exports everything here.

/** The frame rate the look sheet's frame counts were written at. */
export const REFERENCE_FPS = 30;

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

/** A named duration in seconds. */
export function durationSeconds(name: DurationName): number {
  return DURATIONS_AT_REFERENCE_FPS[name] / REFERENCE_FPS;
}
