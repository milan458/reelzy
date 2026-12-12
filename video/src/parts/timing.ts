// Pure frame maths for the parts. Every number comes from motion.ts and fps.
import { durationFrames, secondsToFrames } from "../motion";
import { contrastRatio } from "../schema";

export interface Span {
  start: number;
  length: number;
}

export interface HookTimings {
  /** Frame at which each word starts entering. */
  wordStarts: number[];
  wordInFrames: number;
  exitStart: number;
  exitEnd: number;
}

export function hookTimings(wordCount: number, holdSeconds: number, fps: number): HookTimings {
  const gap = durationFrames("hookWordGap", fps);
  const exitFrames = durationFrames("hookOut", fps);
  const exitEnd = secondsToFrames(holdSeconds, fps);
  return {
    wordStarts: Array.from({ length: wordCount }, (_, i) => i * gap),
    wordInFrames: durationFrames("hookWordIn", fps),
    exitStart: exitEnd - exitFrames,
    exitEnd,
  };
}

export interface CaptionTimings {
  inStart: number;
  inEnd: number;
  outStart: number;
  outEnd: number;
}

export function captionTimings(durationInFrames: number, fps: number): CaptionTimings {
  return {
    inStart: 0,
    inEnd: durationFrames("captionIn", fps),
    outStart: durationInFrames - durationFrames("captionOut", fps),
    outEnd: durationInFrames,
  };
}

export interface EndCardTimings {
  icon: Span;
  name: Span;
  cta: Span;
  credit: Span;
}

export function endCardTimings(fps: number): EndCardTimings {
  const stagger = durationFrames("endCardStagger", fps);
  const length = durationFrames("endCardIn", fps);
  return {
    icon: { start: 0, length },
    name: { start: stagger, length },
    cta: { start: 2 * stagger, length },
    credit: { start: 3 * stagger, length },
  };
}

/** `[before, emphasis, after]`, or `[text, "", ""]` when there is no (found) emphasis. */
export function splitEmphasis(text: string, emphasis?: string): [string, string, string] {
  if (!emphasis) return [text, "", ""];
  const at = text.indexOf(emphasis);
  if (at === -1) return [text, "", ""];
  return [text.slice(0, at), emphasis, text.slice(at + emphasis.length)];
}

/** Whichever of `text` and `background` contrasts more with `accent`. */
export function ctaTextColor(accent: string, text: string, background: string): string {
  return contrastRatio(accent, text) >= contrastRatio(accent, background) ? text : background;
}
