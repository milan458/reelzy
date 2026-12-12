import { stat } from "node:fs/promises";
import path from "node:path";
import { UserError } from "./errors";
import { FFMPEG_HINT, lastLine, run } from "./exec";

/** Exactly the keys of the Source table in docs/plan-format.md, so it can be pasted into a plan as is. */
export interface Source {
  path: string;
  kind: "screen";
  width: number;
  height: number;
  duration: number;
  hasAudio: boolean;
}

/** Extra facts about the file; written to media.json, not part of a plan. */
export interface Media {
  fps: number;
  codec: string;
  /** Clockwise degrees (0, 90, 180 or 270) the player applies to show the video upright. */
  rotation: number;
}

export interface ProbeResult {
  source: Source;
  media: Media;
}

interface ProbeStream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  duration?: string;
  avg_frame_rate?: string;
  r_frame_rate?: string;
  tags?: Record<string, string>;
  side_data_list?: Array<Record<string, unknown>>;
}

export interface ProbeJson {
  streams?: ProbeStream[];
  format?: { duration?: string };
}

function round(n: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function normaliseDegrees(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360;
}

/**
 * Clockwise rotation to apply for display.
 * - `side_data_list` Display Matrix `rotation` is counter-clockwise degrees
 *   (ffprobe prints -90 for a clip that must be turned 90 clockwise), so it is negated.
 * - Legacy `tags.rotate` is clockwise degrees already.
 */
export function readRotation(stream: ProbeStream): number {
  for (const sd of stream.side_data_list ?? []) {
    const r = sd["rotation"];
    if (typeof r === "number" && Number.isFinite(r)) return normaliseDegrees(-r);
    if (typeof r === "string" && r.trim() !== "" && Number.isFinite(Number(r))) return normaliseDegrees(-Number(r));
  }
  const tag = stream.tags?.["rotate"];
  if (tag !== undefined && Number.isFinite(Number(tag))) return normaliseDegrees(Number(tag));
  return 0;
}

function parseRate(value: string | undefined): number {
  if (!value) return 0;
  const [n, d] = value.split("/").map(Number);
  if (n === undefined || !Number.isFinite(n)) return 0;
  const den = d === undefined ? 1 : d;
  if (!Number.isFinite(den) || den === 0) return 0;
  return n / den;
}

/** Pure: turns ffprobe's JSON into the Source facts. Throws UserError when the file has no usable video. */
export function parseProbe(json: ProbeJson, absolutePath: string): ProbeResult {
  const streams = json.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video" && s.width && s.height);
  if (!video || !video.width || !video.height) {
    throw new UserError(`${absolutePath} has no video stream`);
  }
  const rotation = readRotation(video);
  const swap = rotation === 90 || rotation === 270;

  const rawDuration = Number(json.format?.duration ?? video.duration);
  if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
    throw new UserError(`cannot read a duration from ${absolutePath}; is it a normal video file?`);
  }

  // Screen recordings are often variable frame rate, so the average is the honest figure.
  const fps = round(parseRate(video.avg_frame_rate) || parseRate(video.r_frame_rate), 2);

  return {
    source: {
      path: absolutePath,
      kind: "screen",
      width: swap ? video.height : video.width,
      height: swap ? video.width : video.height,
      duration: round(rawDuration, 2),
      hasAudio: streams.some((s) => s.codec_type === "audio"),
    },
    media: { fps, codec: video.codec_name ?? "unknown", rotation },
  };
}

export async function probeVideo(file: string): Promise<ProbeResult> {
  const absolutePath = path.resolve(file);
  let info;
  try {
    info = await stat(absolutePath);
  } catch {
    throw new UserError(`file not found: ${file}`);
  }
  if (!info.isFile()) throw new UserError(`not a file: ${file}`);

  const res = await run(
    "ffprobe",
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", absolutePath],
    FFMPEG_HINT,
  );
  if (res.code !== 0) {
    throw new UserError(`${file} is not a readable video file (${lastLine(res.stderr)})`);
  }
  let json: ProbeJson;
  try {
    json = JSON.parse(res.stdout) as ProbeJson;
  } catch {
    throw new UserError(`${file} is not a readable video file (ffprobe gave no usable output)`);
  }
  return parseProbe(json, absolutePath);
}
