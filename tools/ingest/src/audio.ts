import { FFMPEG_HINT, lastLine, run } from "./exec";
import { UserError } from "./errors";

/** Below this peak level a track is treated as silent (common in screen recordings). */
export const SILENT_MAX_DB = -50;

export interface AudioInfo {
  hasAudio: boolean;
  meanVolumeDb: number | null;
  maxVolumeDb: number | null;
  speechLikely: boolean;
}

export interface Volume {
  meanVolumeDb: number;
  maxVolumeDb: number;
}

function parseDb(raw: string): number {
  // volumedetect prints -inf for digital silence; -91 is its floor for 16-bit audio.
  return /inf/i.test(raw) ? -91 : Number(raw);
}

/** Pure: reads mean/max volume from `volumedetect` text. Null when it printed neither line. */
export function parseVolumeDetect(stderr: string): Volume | null {
  const mean = /mean_volume:\s*(-?inf|-?[\d.]+)\s*dB/i.exec(stderr);
  const max = /max_volume:\s*(-?inf|-?[\d.]+)\s*dB/i.exec(stderr);
  if (!mean?.[1] || !max?.[1]) return null;
  const m = parseDb(mean[1]);
  const x = parseDb(max[1]);
  if (!Number.isFinite(m) || !Number.isFinite(x)) return null;
  return { meanVolumeDb: m, maxVolumeDb: x };
}

/** Pure: the audio.json content from probe facts and the volumedetect result. */
export function buildAudioInfo(hasAudio: boolean, volume: Volume | null): AudioInfo {
  if (!hasAudio) return { hasAudio: false, meanVolumeDb: null, maxVolumeDb: null, speechLikely: false };
  if (!volume) return { hasAudio: true, meanVolumeDb: null, maxVolumeDb: null, speechLikely: false };
  return {
    hasAudio: true,
    meanVolumeDb: volume.meanVolumeDb,
    maxVolumeDb: volume.maxVolumeDb,
    speechLikely: volume.maxVolumeDb >= SILENT_MAX_DB,
  };
}

export async function analyzeAudio(video: string, hasAudio: boolean): Promise<AudioInfo> {
  if (!hasAudio) return buildAudioInfo(false, null);
  const res = await run(
    "ffmpeg",
    ["-hide_banner", "-nostats", "-i", video, "-vn", "-af", "volumedetect", "-f", "null", "-"],
    FFMPEG_HINT,
  );
  if (res.code !== 0) {
    throw new UserError(`ffmpeg could not read the audio track (${lastLine(res.stderr)})`);
  }
  return buildAudioInfo(true, parseVolumeDetect(res.stderr));
}
