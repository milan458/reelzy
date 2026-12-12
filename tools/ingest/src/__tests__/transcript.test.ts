import { chmod, mkdtemp, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { transcribe, parseWhisperJson, whisperLanguage, type WhisperJson } from "../transcript";

const sample = JSON.parse(
  readFileSync(new URL("./fixtures/whisper-sample.json", import.meta.url), "utf8"),
) as WhisperJson;

describe("parseWhisperJson", () => {
  const words = parseWhisperJson(sample);

  it("merges word pieces and attaches punctuation", () => {
    expect(words.map((w) => w.text)).toEqual(["Hello,", "and", "welcome", "to", "DayZero.", "It's", "free!"]);
  });

  it("drops [_BEG_], [BLANK_AUDIO], (music) and empty tokens", () => {
    const all = words.map((w) => w.text).join(" ");
    expect(all).not.toMatch(/BLANK|BEG|music/);
  });

  it("keeps start of the first piece and end of the last", () => {
    expect(words[0]).toEqual({ text: "Hello,", startMs: 320, endMs: 720 });
    expect(words[2]).toEqual({ text: "welcome", startMs: 1000, endMs: 1600 });
    expect(words[4]).toEqual({ text: "DayZero.", startMs: 1900, endMs: 2600 });
  });

  it("does not glue a piece onto a word across a dropped token", () => {
    const w = parseWhisperJson({
      transcription: [
        { offsets: { from: 0, to: 100 }, text: " one" },
        { offsets: { from: 100, to: 200 }, text: " [BLANK_AUDIO]" },
        { offsets: { from: 200, to: 300 }, text: "two" },
      ],
    });
    expect(w.map((x) => x.text)).toEqual(["one", "two"]);
  });

  it("falls back to clock timestamps when offsets are missing", () => {
    const w = parseWhisperJson({
      transcription: [{ timestamps: { from: "00:01:02,500", to: "00:01:03,000" }, text: " hi" }],
    });
    expect(w).toEqual([{ text: "hi", startMs: 62500, endMs: 63000 }]);
  });

  it("returns [] for empty or missing transcription", () => {
    expect(parseWhisperJson({})).toEqual([]);
  });

  it("reads the language", () => {
    expect(whisperLanguage(sample)).toBe("en");
    expect(whisperLanguage({}, "de")).toBe("de");
    expect(whisperLanguage({})).toBe("unknown");
  });
});

describe("transcribe decisions", () => {
  const base = { video: "/nope.mp4", workDir: "/tmp" };
  it("skips when there is no audio", async () => {
    const t = await transcribe({ ...base, audio: { hasAudio: false, meanVolumeDb: null, maxVolumeDb: null, speechLikely: false } });
    expect(t).toEqual({ status: "skipped", reason: "no audio", words: [] });
  });
  it("skips silent audio", async () => {
    const t = await transcribe({ ...base, audio: { hasAudio: true, meanVolumeDb: -91, maxVolumeDb: -91, speechLikely: false } });
    expect(t).toEqual({ status: "skipped", reason: "silent audio", words: [] });
  });
  it("is unavailable, naming the flags, when whisper is missing", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "ingest-t-"));
    const t = await transcribe({
      ...base, workDir: dir,
      audio: { hasAudio: true, meanVolumeDb: -20, maxVolumeDb: -2, speechLikely: true },
      whisperBin: path.join(dir, "missing-whisper"),
    });
    expect(t.status).toBe("unavailable");
    if (t.status === "unavailable") {
      expect(t.reason).toContain("--whisper-bin");
      expect(t.reason).toContain("--whisper-model");
      expect(t.words).toEqual([]);
    }
  });

  const canRun = process.platform !== "win32";
  const loud = { hasAudio: true, meanVolumeDb: -20, maxVolumeDb: -2, speechLikely: true } as const;
  const hasFfmpeg = (() => {
    try {
      execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  })();

  async function setup(script: string) {
    const dir = await mkdtemp(path.join(os.tmpdir(), "ingest-w-"));
    const bin = path.join(dir, "fake-whisper.sh");
    await writeFile(bin, script);
    await chmod(bin, 0o755);
    const model = path.join(dir, "model.bin");
    await writeFile(model, "x");
    const video = path.join(dir, "v.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-c:a", "aac", video]);
    return { dir, bin, model, video };
  }

  it.skipIf(!canRun || !hasFfmpeg)("is unavailable (not an error) when whisper exits non-zero", async () => {
    const { dir, bin, model, video } = await setup("#!/bin/sh\necho 'boom: bad model' >&2\nexit 3\n");
    const t = await transcribe({ video, workDir: dir, audio: loud, whisperBin: bin, whisperModel: model });
    expect(t.status).toBe("unavailable");
    if (t.status === "unavailable") {
      expect(t.reason).toContain("transcription failed");
      expect(t.reason).toContain("exit code 3");
      expect(t.reason).not.toContain("\n");
    }
  });

  it.skipIf(!canRun || !hasFfmpeg)("is unavailable when whisper writes unreadable JSON", async () => {
    const script = '#!/bin/sh\nwhile [ $# -gt 0 ]; do [ "$1" = "-of" ] && OF="$2"; shift; done\necho "not json" > "$OF.json"\n';
    const { dir, bin, model, video } = await setup(script);
    const t = await transcribe({ video, workDir: dir, audio: loud, whisperBin: bin, whisperModel: model });
    expect(t.status).toBe("unavailable");
  });

  it.skipIf(!hasFfmpeg)("is unavailable when ffmpeg cannot extract the WAV", async () => {
    const { dir, bin, model } = await setup("#!/bin/sh\nexit 0\n");
    const t = await transcribe({ video: path.join(dir, "missing.mp4"), workDir: dir, audio: loud, whisperBin: bin, whisperModel: model });
    expect(t.status).toBe("unavailable");
  });
});
