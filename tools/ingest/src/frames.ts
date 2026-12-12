import { mkdir, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { UserError } from "./errors";
import { FFMPEG_HINT, lastLine, run } from "./exec";

export interface FrameEntry {
  file: string;
  time: number;
}

export function frameCount(duration: number, maxFrames: number): number {
  return Math.max(2, Math.min(maxFrames, Math.ceil(duration)));
}

/**
 * Evenly spaced times across the whole duration: the middle of each of `count`
 * equal slices. Midpoints keep every time strictly inside the clip, so the last
 * seek never lands past the final frame.
 */
export function frameTimes(duration: number, count: number): number[] {
  const step = duration / count;
  return Array.from({ length: count }, (_, i) => Math.round((i + 0.5) * step * 1000) / 1000);
}

export function frameName(index: number): string {
  return `${String(index + 1).padStart(4, "0")}.jpg`;
}

/** Scales the long side to `longSide`, but never up: a smaller source keeps its size. */
export function scaleFilter(longSide: number): string {
  return `scale=w='if(gte(iw,ih),min(${longSide},iw),-2)':h='if(gte(iw,ih),-2,min(${longSide},ih))'`;
}

export interface FrameOptions {
  maxFrames: number;
  longSide: number;
  /** Parallel ffmpeg processes. */
  concurrency?: number;
}

/**
 * One ffmpeg call per frame with `-ss` before `-i` (fast input seeking; ffmpeg
 * still decodes from the previous keyframe to the exact time, so the frame is
 * accurate). ffmpeg applies rotation metadata itself, so frames are upright.
 * Writes JPEGs into `framesDir` and returns what it wrote.
 */
export async function extractFrames(
  video: string,
  duration: number,
  framesDir: string,
  opts: FrameOptions,
): Promise<FrameEntry[]> {
  const times = frameTimes(duration, frameCount(duration, opts.maxFrames));
  await mkdir(framesDir, { recursive: true });
  for (const name of await readdir(framesDir)) {
    if (/^\d{4}\.jpg$/.test(name)) await unlink(path.join(framesDir, name));
  }

  const entries: FrameEntry[] = times.map((time, i) => ({ file: frameName(i), time }));
  const workers = Math.max(1, Math.min(opts.concurrency ?? 4, entries.length));
  let next = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      const i = next++;
      const entry = entries[i];
      if (!entry) return;
      const res = await run(
        "ffmpeg",
        [
          "-v", "error", "-y",
          "-ss", String(entry.time),
          "-i", video,
          "-an", "-sn",
          "-frames:v", "1",
          "-vf", scaleFilter(opts.longSide),
          "-q:v", "4",
          path.join(framesDir, entry.file),
        ],
        FFMPEG_HINT,
      );
      if (res.code !== 0) {
        throw new UserError(`ffmpeg could not extract a frame at ${entry.time}s (${lastLine(res.stderr)})`);
      }
    }
  };
  await Promise.all(Array.from({ length: workers }, worker));
  return entries;
}
