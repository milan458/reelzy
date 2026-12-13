// Pure sound-cue maths. No React. The template passes in the frames where zooms
// and captions start; this file decides when each sound plays and how loud.
import { durationFrames } from "../motion";
import { progress } from "./anim";

/** Levels in dB from docs/look-sheet-demo-reel.md (Sound). */
export const SOUND_LEVELS_DB = { music: -20, whoosh: -12, pop: -16 } as const;

/** Decibels to a linear gain (amplitude ratio). */
export function dbToGain(db: number): number {
  return 10 ** (db / 20);
}

export interface Cue {
  id: "whoosh" | "pop";
  /** First frame the sound plays on. */
  from: number;
  gain: number;
}

export interface MusicBed {
  id: string;
  gain: number;
  /** First frame of the fade out. */
  fadeOutStart: number;
  /** Exclusive end: the video's frame count. */
  end: number;
}

export interface SoundCueInput {
  zoomInStartFrames: number[];
  captionStartFrames: number[];
  totalFrames: number;
  fps: number;
  sounds: boolean;
  music: string | null;
}

export interface SoundCueResult {
  cues: Cue[];
  music: MusicBed | null;
}

/** Whoosh and pop cues (sorted, de-duplicated, inside the video) and the music bed. */
export function soundCues(input: SoundCueInput): SoundCueResult {
  const { zoomInStartFrames, captionStartFrames, totalFrames, fps, sounds, music } = input;
  const cues: Cue[] = [];
  if (sounds) {
    const lead = durationFrames("whooshLead", fps);
    const seen = new Set<string>();
    const add = (id: Cue["id"], from: number, db: number) => {
      const frame = Math.max(0, from);
      const key = `${id}@${frame}`;
      if (frame >= totalFrames || seen.has(key)) return;
      seen.add(key);
      cues.push({ id, from: frame, gain: dbToGain(db) });
    };
    for (const start of zoomInStartFrames) add("whoosh", start - lead, SOUND_LEVELS_DB.whoosh);
    for (const start of captionStartFrames) add("pop", start, SOUND_LEVELS_DB.pop);
    // Whoosh sorts before pop on the same frame.
    cues.sort((a, b) => a.from - b.from || (a.id === b.id ? 0 : a.id === "whoosh" ? -1 : 1));
  }
  const bed: MusicBed | null =
    music === null
      ? null
      : {
          id: music,
          gain: dbToGain(SOUND_LEVELS_DB.music),
          fadeOutStart: totalFrames - durationFrames("musicFadeOut", fps),
          end: totalFrames,
        };
  return { cues, music: bed };
}

/** The bed's volume at a frame: full until fadeOutStart, 0 at end - 1 on the exit curve, 0 from end. */
export function musicVolumeAt(frame: number, bed: MusicBed): number {
  if (frame >= bed.end - 1) return 0;
  if (frame <= bed.fadeOutStart) return bed.gain;
  return bed.gain * (1 - progress(frame, bed.fadeOutStart, bed.end - 1 - bed.fadeOutStart, "exit"));
}
