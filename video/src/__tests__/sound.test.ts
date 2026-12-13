import { describe, expect, it } from "vitest";
import { SOUND_LEVELS_DB, dbToGain, musicVolumeAt, soundCues } from "../parts/sound";

const base = { zoomInStartFrames: [20, 80], captionStartFrames: [0, 60, 110], totalFrames: 150, fps: 30, sounds: true, music: "bed-01" };

describe("dbToGain", () => {
  it("converts the look sheet levels", () => {
    expect(dbToGain(-20)).toBeCloseTo(0.1, 4);
    expect(dbToGain(-12)).toBeCloseTo(0.2512, 4);
    expect(dbToGain(-16)).toBeCloseTo(0.1585, 4);
  });
});

describe("soundCues", () => {
  it("places whooshes and pops for the defaults, sorted", () => {
    const { cues } = soundCues(base);
    expect(cues.map((c) => [c.id, c.from])).toEqual([
      ["pop", 0], ["whoosh", 16], ["pop", 60], ["whoosh", 76], ["pop", 110],
    ]);
    expect(cues[1]!.gain).toBeCloseTo(dbToGain(SOUND_LEVELS_DB.whoosh), 6);
    expect(cues[0]!.gain).toBeCloseTo(dbToGain(SOUND_LEVELS_DB.pop), 6);
  });
  it("scales the whoosh lead with fps", () => {
    const { cues } = soundCues({ ...base, fps: 60, totalFrames: 300, zoomInStartFrames: [40], captionStartFrames: [] });
    expect(cues).toEqual([{ id: "whoosh", from: 32, gain: dbToGain(-12) }]);
  });
  it("clamps to frame 0, drops cues at the end, merges duplicates", () => {
    const { cues } = soundCues({ ...base, zoomInStartFrames: [2, 50, 50], captionStartFrames: [150] });
    expect(cues.map((c) => [c.id, c.from])).toEqual([["whoosh", 0], ["whoosh", 46]]);
  });
  it("puts whoosh before pop on the same frame", () => {
    const { cues } = soundCues({ ...base, zoomInStartFrames: [34], captionStartFrames: [30] });
    expect(cues.map((c) => c.id)).toEqual(["whoosh", "pop"]);
  });
  it("gives no cues when sounds is false and no bed when music is null", () => {
    expect(soundCues({ ...base, sounds: false }).cues).toEqual([]);
    expect(soundCues({ ...base, sounds: false }).music).not.toBeNull();
    expect(soundCues({ ...base, music: null }).music).toBeNull();
  });
  it("describes the bed", () => {
    const { music } = soundCues(base);
    expect(music).toEqual({ id: "bed-01", gain: dbToGain(-20), fadeOutStart: 135, end: 150 });
  });
});

describe("musicVolumeAt", () => {
  const bed = soundCues(base).music!;
  it("holds, fades, and ends silent", () => {
    expect(musicVolumeAt(0, bed)).toBeCloseTo(0.1, 6);
    expect(musicVolumeAt(bed.fadeOutStart, bed)).toBeCloseTo(0.1, 6);
    expect(musicVolumeAt(bed.end - 1, bed)).toBe(0);
    expect(musicVolumeAt(bed.end, bed)).toBe(0);
    let prev = Infinity;
    for (let f = 0; f <= bed.end + 2; f++) {
      const v = musicVolumeAt(f, bed);
      expect(v).toBeLessThanOrEqual(prev + 1e-12);
      prev = v;
    }
    for (let f = bed.fadeOutStart + 1; f < bed.end - 1; f++) {
      const v = musicVolumeAt(f, bed);
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(0.1);
    }
  });
});
