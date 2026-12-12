import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { UserError } from "../errors";
import { parseProbe, type ProbeJson } from "../probe";

const fixture = (name: string): ProbeJson =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as ProbeJson;

describe("parseProbe", () => {
  it("reads a plain landscape file", () => {
    const { source, media } = parseProbe(fixture("ffprobe-landscape.json"), "/a/b.mp4");
    expect(source).toEqual({
      path: "/a/b.mp4", kind: "screen", width: 1920, height: 1080, duration: 12.5, hasAudio: true,
    });
    expect(media).toEqual({ fps: 30, codec: "h264", rotation: 0 });
  });

  it("source holds exactly the six plan Source keys, in order", () => {
    const { source } = parseProbe(fixture("ffprobe-landscape.json"), "/a/b.mp4");
    expect(Object.keys(source)).toEqual(["path", "kind", "width", "height", "duration", "hasAudio"]);
  });

  it("uses the average frame rate and finds audio in any stream position", () => {
    const { source: s, media } = parseProbe(fixture("ffprobe-iphone-sidedata.json"), "/x.mp4");
    expect(media.fps).toBe(59.07);
    expect(s.hasAudio).toBe(true);
    expect(s.width).toBe(1206);
    expect(s.height).toBe(2622);
    expect(s.duration).toBe(16.34);
    expect(media.rotation).toBe(0);
  });

  it("swaps width and height for side_data_list rotation", () => {
    const { source: s, media } = parseProbe(fixture("ffprobe-rotated-sidedata.json"), "/x.mp4");
    expect(s.width).toBe(1080);
    expect(s.height).toBe(1920);
    expect(media.rotation).toBe(90);
    expect(s.duration).toBe(8.02);
  });

  it("swaps width and height for legacy tags.rotate", () => {
    const { source: s, media } = parseProbe(fixture("ffprobe-rotated-legacy.json"), "/x.mp4");
    expect(s.width).toBe(720);
    expect(s.height).toBe(1280);
    expect(media.rotation).toBe(90);
    expect(s.hasAudio).toBe(false);
  });

  it("handles 270 and 180 degree forms", () => {
    const base = fixture("ffprobe-landscape.json");
    const video = { ...base.streams![1]!, side_data_list: [{ rotation: 90 }] };
    expect(parseProbe({ ...base, streams: [video] }, "/x").media.rotation).toBe(270);
    expect(parseProbe({ ...base, streams: [video] }, "/x").source.width).toBe(1080);
    const flipped = { ...base.streams![1]!, side_data_list: [{ rotation: 180 }] };
    const r = parseProbe({ ...base, streams: [flipped] }, "/x");
    expect(r.media.rotation).toBe(180);
    expect(r.source.width).toBe(1920);
  });

  it("rejects files without a video stream or duration", () => {
    expect(() => parseProbe({ streams: [{ codec_type: "audio" }], format: { duration: "3" } }, "/x")).toThrow(UserError);
    expect(() => parseProbe({ streams: [{ codec_type: "video", width: 10, height: 10 }], format: {} }, "/x")).toThrow(UserError);
  });
});
