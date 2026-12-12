import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const recording = path.resolve(root, "../../testdata/rec-01-iphone-web.mp4");
const tsxCli = createRequire(import.meta.url).resolve("tsx/cli");
const cli = path.join(root, "src/cli.ts");

function hasFfmpeg(): boolean {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe.skipIf(!existsSync(recording) || !hasFfmpeg())("CLI on the test recording", () => {
  it("writes all outputs", () => {
    const out = mkdtempSync(path.join(os.tmpdir(), "ingest-it-"));
    const res = spawnSync(process.execPath, [tsxCli, cli, recording, "--out", out], { encoding: "utf8" });
    expect(res.status, res.stderr).toBe(0);

    const read = (f: string) => JSON.parse(readFileSync(path.join(out, f), "utf8"));
    const source = read("source.json");
    expect(source.path).toBe(recording);
    expect(source.kind).toBe("screen");
    expect(source.width).toBe(1206);
    expect(source.height).toBe(2622);
    expect(Object.keys(source)).toEqual(["path", "kind", "width", "height", "duration", "hasAudio"]);
    expect(read("media.json")).toMatchObject({ codec: "hevc", rotation: 0 });
    expect(Math.abs(source.duration - 16.34)).toBeLessThanOrEqual(0.02);

    const frames = read("frames.json") as Array<{ file: string; time: number }>;
    expect(frames).toHaveLength(Math.max(2, Math.min(30, Math.ceil(source.duration))));
    for (const f of frames) {
      expect(f.time).toBeGreaterThan(0);
      expect(f.time).toBeLessThan(source.duration);
      expect(existsSync(path.join(out, "frames", f.file))).toBe(true);
    }
    expect(readdirSync(path.join(out, "frames"))).toHaveLength(frames.length);

    const audio = read("audio.json");
    expect(audio.hasAudio).toBe(true);
    expect(typeof audio.speechLikely).toBe("boolean");
    expect(["skipped", "unavailable", "ok"]).toContain(read("transcript.json").status);
    expect(res.stdout.trim().split("\n").at(-1)).toContain(`${frames.length} frames`);
  }, 120_000);

  it("fails with one line for a missing file", () => {
    const out = mkdtempSync(path.join(os.tmpdir(), "ingest-it-"));
    const res = spawnSync(process.execPath, [tsxCli, cli, "/no/such/file.mp4", "--out", out], { encoding: "utf8" });
    expect(res.status).toBe(1);
    expect(res.stderr.trim().split("\n")).toHaveLength(1);
  }, 30_000);
});
