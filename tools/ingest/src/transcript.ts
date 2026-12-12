import { access, constants, readFile, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { UserError } from "./errors";
import { FFMPEG_HINT, lastLine, run } from "./exec";
import type { AudioInfo } from "./audio";

export interface Word {
  text: string;
  startMs: number;
  endMs: number;
}

export type Transcript =
  | { status: "skipped"; reason: "no audio" | "silent audio"; words: [] }
  | { status: "unavailable"; reason: string; words: [] }
  | { status: "ok"; language: string; words: Word[] };

interface WhisperSegment {
  text?: unknown;
  offsets?: { from?: unknown; to?: unknown };
  timestamps?: { from?: unknown; to?: unknown };
}

/** The parts of whisper.cpp's `-oj` output that this tool reads. */
export interface WhisperJson {
  result?: { language?: unknown };
  transcription?: WhisperSegment[];
}

/** "00:00:01,250" -> 1250 */
function clockToMs(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const m = /^(\d+):(\d+):(\d+)[,.](\d+)$/.exec(value.trim());
  if (!m) return null;
  const [, h, mi, s, frac] = m;
  return (Number(h) * 3600 + Number(mi) * 60 + Number(s)) * 1000 + Math.round(Number(`0.${frac}`) * 1000);
}

function segmentMs(seg: WhisperSegment, key: "from" | "to"): number | null {
  const off = seg.offsets?.[key];
  if (typeof off === "number" && Number.isFinite(off)) return Math.round(off);
  return clockToMs(seg.timestamps?.[key]);
}

function isNonSpeech(text: string): boolean {
  return text === "" || /^\[.*\]$/.test(text) || /^\(.*\)$/.test(text);
}

/**
 * Pure: whisper.cpp JSON (run with `-ml 1`) to words.
 * A token whose raw text starts with a space begins a new word; one without
 * (word pieces, punctuation, "'s") is glued to the word before it and extends
 * its end time. Empty and bracketed non-speech tokens such as [BLANK_AUDIO]
 * are dropped and also end the current word.
 */
export function parseWhisperJson(json: WhisperJson): Word[] {
  const words: Word[] = [];
  let open = false; // true when the last kept token can still be extended
  for (const seg of json.transcription ?? []) {
    const raw = typeof seg.text === "string" ? seg.text : "";
    const text = raw.trim();
    if (isNonSpeech(text)) {
      open = false;
      continue;
    }
    const startMs = segmentMs(seg, "from");
    const endMs = segmentMs(seg, "to");
    if (startMs === null || endMs === null) continue;
    const last = words[words.length - 1];
    const startsWord = /^\s/.test(raw);
    if (last && open && !startsWord) {
      last.text += text;
      last.endMs = Math.max(last.endMs, endMs);
    } else {
      words.push({ text, startMs, endMs: Math.max(startMs, endMs) });
    }
    open = true;
  }
  return words;
}

export function whisperLanguage(json: WhisperJson, requested?: string): string {
  const l = json.result?.language;
  if (typeof l === "string" && l) return l;
  return requested && requested !== "auto" ? requested : "unknown";
}

async function isFile(p: string): Promise<boolean> {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}

/** Finds a program on PATH (honours PATHEXT on Windows). Returns null when absent. */
export async function findOnPath(name: string, env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  const dirs = (env["PATH"] ?? env["Path"] ?? "").split(path.delimiter).filter(Boolean);
  const exts = process.platform === "win32" ? (env["PATHEXT"] ?? ".EXE;.CMD;.BAT").split(";") : [""];
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = path.join(dir, name + ext);
      if (!(await isFile(candidate))) continue;
      try {
        await access(candidate, constants.X_OK);
        return candidate;
      } catch {
        // not executable, keep looking
      }
    }
  }
  return null;
}

export interface TranscribeOptions {
  video: string;
  /** Directory for the temporary WAV and whisper's raw JSON; both are deleted afterwards. */
  workDir: string;
  audio: AudioInfo;
  whisperBin?: string;
  whisperModel?: string;
  language?: string;
}

export async function transcribe(opts: TranscribeOptions): Promise<Transcript> {
  const { audio } = opts;
  if (!audio.hasAudio) return { status: "skipped", reason: "no audio", words: [] };
  if (!audio.speechLikely) return { status: "skipped", reason: "silent audio", words: [] };

  const missing: string[] = [];
  let bin: string | null = null;
  if (opts.whisperBin) {
    bin = (await isFile(opts.whisperBin)) ? opts.whisperBin : null;
    if (!bin) missing.push(`whisper binary not found at ${opts.whisperBin}; pass a valid --whisper-bin <path>`);
  } else {
    bin = await findOnPath("whisper-cli");
    if (!bin) missing.push("whisper-cli not found on PATH; install whisper.cpp or pass --whisper-bin <path>");
  }
  let model: string | null = null;
  if (opts.whisperModel) {
    model = (await isFile(opts.whisperModel)) ? opts.whisperModel : null;
    if (!model) missing.push(`whisper model not found at ${opts.whisperModel}; pass a valid --whisper-model <path>`);
  } else {
    missing.push("no whisper model given; pass --whisper-model <path to a ggml .bin model>");
  }
  if (!bin || !model) return { status: "unavailable", reason: missing.join("; "), words: [] };

  const unavailable = (e: unknown): Transcript => ({
    status: "unavailable",
    reason: `transcription failed: ${(e instanceof Error ? e.message : String(e)).split(/\r?\n/)[0]}`,
    words: [],
  });

  const wav = path.join(opts.workDir, "audio-16k.wav");
  const rawPrefix = path.join(opts.workDir, "whisper-raw");
  const rawJson = `${rawPrefix}.json`;
  try {
    const ff = await run(
      "ffmpeg",
      ["-v", "error", "-y", "-i", opts.video, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav],
      FFMPEG_HINT,
    );
    if (ff.code !== 0) throw new UserError(`ffmpeg could not extract audio for transcription (${lastLine(ff.stderr)})`);

    const language = opts.language ?? "auto";
    const w = await run(bin, ["-m", model, "-f", wav, "-l", language, "-ml", "1", "-oj", "-of", rawPrefix, "-np"]);
    if (w.code !== 0) throw new UserError(`whisper failed with exit code ${w.code} (${lastLine(w.stderr || w.stdout)})`);

    let json: WhisperJson;
    try {
      json = JSON.parse(await readFile(rawJson, "utf8")) as WhisperJson;
    } catch {
      throw new UserError("whisper finished but its JSON output could not be read");
    }
    return { status: "ok", language: whisperLanguage(json, opts.language), words: parseWhisperJson(json) };
  } catch (e) {
    // A broken transcription tool must not stop the run; step captions still work.
    return unavailable(e);
  } finally {
    await unlink(wav).catch(() => undefined);
    await unlink(rawJson).catch(() => undefined);
  }
}
