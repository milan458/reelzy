import { describe, expect, it } from "vitest";
import { parseCli } from "../cli";
import { UserError } from "../errors";

describe("parseCli", () => {
  it("applies defaults", () => {
    expect(parseCli(["a.mp4", "--out", "o"])).toEqual({ video: "a.mp4", out: "o", maxFrames: 30, frameLongSide: 512 });
  });
  it("reads every option", () => {
    const o = parseCli(["a.mp4", "--out", "o", "--max-frames", "10", "--frame-long-side", "256",
      "--whisper-bin", "/w", "--whisper-model", "/m", "--language", "de"]);
    expect(o).toMatchObject({ maxFrames: 10, frameLongSide: 256, whisperBin: "/w", whisperModel: "/m", language: "de" });
  });
  it("rejects missing --out, missing video and bad numbers with UserError", () => {
    expect(() => parseCli(["a.mp4"])).toThrow(UserError);
    expect(() => parseCli(["--out", "o"])).toThrow(UserError);
    expect(() => parseCli(["a.mp4", "--out", "o", "--max-frames", "x"])).toThrow(UserError);
    expect(() => parseCli(["a.mp4", "--out", "o", "--bogus"])).toThrow(UserError);
  });
});
