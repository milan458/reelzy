import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { frameCount, frameName, frameTimes, scaleFilter } from "../frames";

function hasFfmpeg(): boolean {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("scaleFilter", () => {
  it("caps the long side at the requested size and never exceeds the source", () => {
    expect(scaleFilter(512)).toBe("scale=w='if(gte(iw,ih),min(512,iw),-2)':h='if(gte(iw,ih),-2,min(512,ih))'");
  });

  it.skipIf(!hasFfmpeg())("keeps a small source at its own size and shrinks a large one", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "ingest-scale-"));
    const size = (src: string, long: number): string => {
      const out = path.join(dir, `${src}-${long}.jpg`);
      execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=red:s=${src}:d=1`,
        "-frames:v", "1", "-vf", scaleFilter(long), out]);
      return execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", out], { encoding: "utf8" }).trim();
    };
    expect(size("200x100", 512)).toBe("200,100");
    expect(size("100x200", 512)).toBe("100,200");
    expect(size("1000x500", 512)).toBe("512,256");
    expect(size("500x1000", 512)).toBe("256,512");
  });
});

describe("frame spacing", () => {
  it("uses at least 2 frames for a 0.5 s clip, all inside it", () => {
    const n = frameCount(0.5, 30);
    expect(n).toBe(2);
    expect(frameTimes(0.5, n)).toEqual([0.125, 0.375]);
  });

  it("uses ceil(duration) frames for 16.34 s, evenly spaced", () => {
    const n = frameCount(16.34, 30);
    expect(n).toBe(17);
    const t = frameTimes(16.34, n);
    expect(t).toHaveLength(17);
    expect(t[0]).toBeGreaterThan(0);
    expect(t[16]).toBeLessThan(16.34);
    const step = 16.34 / 17;
    for (let i = 1; i < t.length; i++) expect(t[i]! - t[i - 1]!).toBeCloseTo(step, 2);
  });

  it("caps 300 s at max-frames", () => {
    const n = frameCount(300, 30);
    expect(n).toBe(30);
    const t = frameTimes(300, n);
    expect(t[0]).toBe(5);
    expect(t[29]).toBe(295);
    expect(frameCount(300, 10)).toBe(10);
  });

  it("never goes below 2 even if max-frames is smaller", () => {
    expect(frameCount(100, 1)).toBe(2);
  });

  it("names files 0001.jpg onwards", () => {
    expect(frameName(0)).toBe("0001.jpg");
    expect(frameName(29)).toBe("0030.jpg");
  });
});
