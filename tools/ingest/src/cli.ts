import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { analyzeAudio } from "./audio";
import { UserError } from "./errors";
import { FFMPEG_HINT, run } from "./exec";
import { extractFrames } from "./frames";
import { probeVideo } from "./probe";
import { transcribe } from "./transcript";

const USAGE =
  "usage: npm run ingest -- <video> --out <dir> [--max-frames 30] [--frame-long-side 512] [--whisper-bin <path>] [--whisper-model <path>] [--language <code>]";

export interface CliOptions {
  video: string;
  out: string;
  maxFrames: number;
  frameLongSide: number;
  whisperBin?: string;
  whisperModel?: string;
  language?: string;
}

function intOption(name: string, raw: string | undefined, fallback: number, min: number): number {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min) throw new UserError(`--${name} must be a whole number of at least ${min}`);
  return n;
}

export function parseCli(argv: string[]): CliOptions {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: "string" },
        "max-frames": { type: "string" },
        "frame-long-side": { type: "string" },
        "whisper-bin": { type: "string" },
        "whisper-model": { type: "string" },
        language: { type: "string" },
      },
    });
  } catch (e) {
    throw new UserError(`${(e as Error).message}. ${USAGE}`);
  }
  const { values, positionals } = parsed;
  if (positionals.length !== 1 || !positionals[0]) throw new UserError(`expected one video file. ${USAGE}`);
  if (!values.out) throw new UserError(`--out <dir> is required. ${USAGE}`);
  const opts: CliOptions = {
    video: positionals[0],
    out: values.out,
    maxFrames: intOption("max-frames", values["max-frames"], 30, 2),
    frameLongSide: intOption("frame-long-side", values["frame-long-side"], 512, 16),
  };
  if (values["whisper-bin"]) opts.whisperBin = values["whisper-bin"];
  if (values["whisper-model"]) opts.whisperModel = values["whisper-model"];
  if (values.language) opts.language = values.language;
  return opts;
}

async function writeJson(file: string, data: unknown): Promise<void> {
  await writeFile(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export async function main(argv: string[]): Promise<void> {
  const opts = parseCli(argv);

  for (const tool of ["ffmpeg", "ffprobe"]) {
    const res = await run(tool, ["-version"], FFMPEG_HINT);
    if (res.code !== 0) throw new UserError(`${tool} is installed but does not run. ${FFMPEG_HINT}`);
  }

  const outDir = path.resolve(opts.out);
  try {
    await mkdir(path.join(outDir, "frames"), { recursive: true });
  } catch (e) {
    throw new UserError(`cannot write to output folder ${opts.out} (${(e as NodeJS.ErrnoException).code ?? (e as Error).message})`);
  }

  const { source, media } = await probeVideo(opts.video);
  const frames = await extractFrames(source.path, source.duration, path.join(outDir, "frames"), {
    maxFrames: opts.maxFrames,
    longSide: opts.frameLongSide,
  });
  const audio = await analyzeAudio(source.path, source.hasAudio);
  const transcript = await transcribe({
    video: source.path,
    workDir: outDir,
    audio,
    ...(opts.whisperBin ? { whisperBin: opts.whisperBin } : {}),
    ...(opts.whisperModel ? { whisperModel: opts.whisperModel } : {}),
    ...(opts.language ? { language: opts.language } : {}),
  });

  try {
    await writeJson(path.join(outDir, "source.json"), source);
    await writeJson(path.join(outDir, "media.json"), media);
    await writeJson(path.join(outDir, "frames.json"), frames);
    await writeJson(path.join(outDir, "audio.json"), audio);
    await writeJson(path.join(outDir, "transcript.json"), transcript);
  } catch (e) {
    throw new UserError(`cannot write to output folder ${opts.out} (${(e as NodeJS.ErrnoException).code ?? (e as Error).message})`);
  }

  const transcriptNote =
    transcript.status === "ok"
      ? `ok (${transcript.words.length} words)`
      : transcript.status === "skipped"
        ? `skipped (${transcript.reason})`
        : "unavailable";
  if (transcript.status === "unavailable") console.log(`note: transcript unavailable: ${transcript.reason}`);
  console.log(
    `${source.duration.toFixed(2)}s, ${source.width}x${source.height}, ${frames.length} frames written, transcript ${transcriptNote}`,
  );
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(path.resolve(entry)).href) {
  main(process.argv.slice(2)).catch((e: unknown) => {
    if (e instanceof UserError) {
      console.error(`error: ${e.message}`);
      process.exit(1);
    }
    console.error(e);
    process.exit(2);
  });
}
