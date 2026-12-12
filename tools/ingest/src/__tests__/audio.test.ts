import { describe, expect, it } from "vitest";
import { buildAudioInfo, parseVolumeDetect } from "../audio";

const speech = `
[Parsed_volumedetect_0 @ 0x6000] n_samples: 1440000
[Parsed_volumedetect_0 @ 0x6000] mean_volume: -23.4 dB
[Parsed_volumedetect_0 @ 0x6000] max_volume: -3.1 dB
[Parsed_volumedetect_0 @ 0x6000] histogram_3db: 12
`;
const silent = `
[Parsed_volumedetect_0 @ 0x6000] mean_volume: -91.0 dB
[Parsed_volumedetect_0 @ 0x6000] max_volume: -91.0 dB
`;
const inf = `
[Parsed_volumedetect_0 @ 0x6000] mean_volume: -inf dB
[Parsed_volumedetect_0 @ 0x6000] max_volume: -inf dB
`;

describe("parseVolumeDetect", () => {
  it("reads mean and max", () => {
    expect(parseVolumeDetect(speech)).toEqual({ meanVolumeDb: -23.4, maxVolumeDb: -3.1 });
  });
  it("reads a silent track", () => {
    expect(parseVolumeDetect(silent)).toEqual({ meanVolumeDb: -91, maxVolumeDb: -91 });
  });
  it("maps -inf to -91", () => {
    expect(parseVolumeDetect(inf)).toEqual({ meanVolumeDb: -91, maxVolumeDb: -91 });
  });
  it("returns null when there is no volumedetect output", () => {
    expect(parseVolumeDetect("Stream mapping:\n")).toBeNull();
  });
});

describe("buildAudioInfo", () => {
  it("is speechLikely for audible audio", () => {
    expect(buildAudioInfo(true, parseVolumeDetect(speech))).toEqual({
      hasAudio: true, meanVolumeDb: -23.4, maxVolumeDb: -3.1, speechLikely: true,
    });
  });
  it("is not speechLikely for a silent track", () => {
    const a = buildAudioInfo(true, parseVolumeDetect(silent));
    expect(a.hasAudio).toBe(true);
    expect(a.speechLikely).toBe(false);
  });
  it("treats exactly -50 dB as audible and just below as silent", () => {
    expect(buildAudioInfo(true, { meanVolumeDb: -60, maxVolumeDb: -50 }).speechLikely).toBe(true);
    expect(buildAudioInfo(true, { meanVolumeDb: -60, maxVolumeDb: -50.1 }).speechLikely).toBe(false);
  });
  it("handles no audio stream", () => {
    expect(buildAudioInfo(false, null)).toEqual({
      hasAudio: false, meanVolumeDb: null, maxVolumeDb: null, speechLikely: false,
    });
  });
});
