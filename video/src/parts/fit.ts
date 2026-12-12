// Pure line fitting. No React, no DOM: the caller supplies the measuring function.

export interface FitInput {
  words: string[];
  /** Width in px of `text` set at `fontSize`. */
  measure: (text: string, fontSize: number) => number;
  maxWidth: number;
  maxLines: number;
  /** Font sizes to try, in order. */
  sizes: number[];
}

export interface FitResult {
  fontSize: number;
  /** Words per line. */
  lines: string[][];
  /** True when no size fitted; the result is then the last size, wrapped. */
  overflow?: true;
}

interface Wrapped {
  lines: string[][];
  fits: boolean;
}

function wrapAt(words: string[], measure: FitInput["measure"], maxWidth: number, maxLines: number, size: number): Wrapped {
  const lines: string[][] = [];
  let fits = true;
  let current: string[] = [];
  for (const word of words) {
    if (measure(word, size) > maxWidth) fits = false; // one word alone is too wide
    const candidate = [...current, word];
    if (current.length === 0 || measure(candidate.join(" "), size) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = [word];
    }
  }
  if (current.length > 0) lines.push(current);
  if (lines.length > maxLines) fits = false;
  return { lines, fits };
}

/** Greedy word wrap at each size; the first size that fits wins. */
export function fitText({ words, measure, maxWidth, maxLines, sizes }: FitInput): FitResult {
  if (sizes.length === 0) throw new Error("fitText needs at least one size");
  let last: Wrapped = { lines: [], fits: false };
  let lastSize = sizes[0]!;
  for (const size of sizes) {
    const wrapped = wrapAt(words, measure, maxWidth, maxLines, size);
    if (wrapped.fits) return { fontSize: size, lines: wrapped.lines };
    last = wrapped;
    lastSize = size;
  }
  return { fontSize: lastSize, lines: last.lines, overflow: true };
}

/** Sizes from `from` down to `to` (inclusive) in steps of `step`. */
export function sizeRange(from: number, to: number, step: number): number[] {
  const sizes: number[] = [];
  for (let s = from; s >= to; s -= step) sizes.push(s);
  return sizes;
}
