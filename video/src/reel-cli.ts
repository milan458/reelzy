// npm run reel -- <plan.json> <brand.json> <out.mp4|out.png> [--frame=N] [--browser-executable=PATH]
// Validates both files, makes the source files reachable by Remotion's browser by staging them
// under public/.staged/<run id>/, renders the plan's composition, and removes the staged files.
import { spawnSync } from "node:child_process";
import * as nodeFs from "node:fs";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { firstUnsupportedSource, UNSUPPORTED_SOURCE_MESSAGE } from "./formats/demo-reel-timeline";
import { secondsToFrames } from "./motion";
import { finishedSeconds, validateBrand, validatePlan } from "./schema";
import type { Brand, Media, Plan } from "./schema";
import { runValidate } from "./validate-cli";

export const USAGE =
  "usage: npm run reel -- <plan.json> <brand.json> <out.mp4|out.png> [--frame=N] [--browser-executable=PATH]";

/** Folder under public/ that holds one sub-folder per run. Git-ignored. */
export const STAGED_DIR = ".staged";

/** A problem the user can fix. Its message is one line and is printed without a stack. */
export class UserError extends Error {}

/** The plan or brand failed validation. Its message holds the validate lines, printed as they are. */
export class ValidationFailed extends UserError {}

// ---------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------

export interface ReelArgs {
  planFile: string;
  brandFile: string;
  out: string;
  kind: "mp4" | "png";
  /** Only for png. */
  frame: number | null;
  browserExecutable: string | null;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; line: string };

export function parseReelArgs(argv: readonly string[], env: Readonly<Record<string, string | undefined>> = {}): Parsed<ReelArgs> {
  const positional: string[] = [];
  let frameText: string | null = null;
  let browser: string | null = null;
  for (const arg of argv) {
    if (arg.startsWith("--frame=")) frameText = arg.slice("--frame=".length);
    else if (arg.startsWith("--browser-executable=")) browser = arg.slice("--browser-executable=".length);
    else if (arg.startsWith("--")) return { ok: false, line: `unknown option "${arg}"; ${USAGE}` };
    else positional.push(arg);
  }
  const [planFile, brandFile, out, extra] = positional;
  if (!planFile || !brandFile || !out || extra !== undefined) return { ok: false, line: USAGE };

  const ext = path.extname(out).toLowerCase();
  if (ext !== ".mp4" && ext !== ".png") {
    return { ok: false, line: `output "${out}" must end in .mp4 (a video) or .png (one still)` };
  }
  const kind = ext === ".mp4" ? "mp4" : "png";

  let frame: number | null = null;
  if (frameText !== null) {
    if (kind === "mp4") return { ok: false, line: "--frame only applies to a .png output" };
    if (!/^\d+$/.test(frameText)) return { ok: false, line: `--frame=${frameText} is not a whole number of frames` };
    frame = Number(frameText);
  } else if (kind === "png") {
    return { ok: false, line: "a .png output needs --frame=N (the frame to render)" };
  }

  if (browser === "") return { ok: false, line: "--browser-executable needs a path" };
  const browserExecutable = browser ?? (env.REMOTION_BROWSER_EXECUTABLE || null);
  return { ok: true, value: { planFile, brandFile, out, kind, frame, browserExecutable } };
}

// ---------------------------------------------------------------------------
// Staging
// ---------------------------------------------------------------------------

export interface StageEntry {
  /** A source of the plan, or the brand icon. */
  role: "source" | "icon";
  /** The source id; "icon" for the brand icon. */
  id: string;
  /** Where the file is named in the plan or brand, for messages. */
  planKey: string;
  /** Absolute path of the user's file. */
  from: string;
  /** staticFile() name, relative to public/. */
  name: string;
}

/** A file name made only of safe characters. */
const safeBase = (id: string): string => id.replace(/[^A-Za-z0-9_-]/g, "_") || "_";

/** What to stage for one run: every source, then the brand icon if any. Names are unique. */
export function stagingPlan(
  plan: Pick<Plan, "sources">,
  brand: Pick<Brand, "icon">,
  runId: string,
): StageEntry[] {
  const used = new Set<string>();
  const entries: StageEntry[] = [];
  const add = (role: StageEntry["role"], id: string, planKey: string, from: string) => {
    const ext = path.extname(from);
    let base = safeBase(id);
    for (let n = 2; used.has((base + ext).toLowerCase()); n += 1) base = `${safeBase(id)}-${n}`;
    used.add((base + ext).toLowerCase());
    entries.push({ role, id, planKey, from, name: `${STAGED_DIR}/${runId}/${base}${ext}` });
  };
  for (const [id, source] of Object.entries(plan.sources)) add("source", id, `sources.${id}.path`, source.path);
  if (brand.icon) add("icon", "icon", "icon", brand.icon);
  return entries;
}

/** The `media` prop for a staging plan. */
export function mediaProp(entries: readonly StageEntry[]): Media {
  const sources = Object.fromEntries(entries.filter((e) => e.role === "source").map((e) => [e.id, e.name]));
  const icon = entries.find((e) => e.role === "icon");
  return icon ? { sources, icon: icon.name } : { sources };
}

/** The file system calls staging needs; tests pass a fake to force each fallback. */
export interface StageFs {
  existsSync(p: string): boolean;
  statSync(p: string): { isFile(): boolean };
  mkdirSync(p: string, options: { recursive: true }): unknown;
  linkSync(from: string, to: string): void;
  symlinkSync(target: string, to: string): void;
  copyFileSync(from: string, to: string): void;
  rmSync(p: string, options: { recursive: true; force: true }): void;
}

export type StageMethod = "hardlink" | "symlink" | "copy";

/** Puts `from` at `to`: hard link first, then symbolic link, then a copy. */
export function linkOrCopy(from: string, to: string, fs: StageFs): StageMethod {
  try {
    fs.linkSync(from, to);
    return "hardlink";
  } catch {
    // Different volume, or links refused (Windows without rights): try the next way.
  }
  try {
    fs.symlinkSync(from, to);
    return "symlink";
  } catch {
    // Fall through to a copy.
  }
  fs.copyFileSync(from, to);
  return "copy";
}

/** Checks every file exists, then stages them under publicDir. Throws UserError naming the plan key. */
export function stageFiles(entries: readonly StageEntry[], publicDir: string, fs: StageFs): StageMethod[] {
  for (const e of entries) {
    if (!fs.existsSync(e.from)) throw new UserError(`${e.planKey}: file not found: ${e.from}`);
    if (!fs.statSync(e.from).isFile()) throw new UserError(`${e.planKey}: not a file: ${e.from}`);
  }
  const methods: StageMethod[] = [];
  for (const e of entries) {
    const to = path.join(publicDir, ...e.name.split("/"));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    try {
      methods.push(linkOrCopy(e.from, to, fs));
    } catch (err) {
      throw new UserError(`${e.planKey}: cannot stage ${e.from}: ${firstLine(err)}`);
    }
  }
  return methods;
}

/** The result of running a program: what spawnSync gives, reduced to what the probe reads. */
export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: NodeJS.ErrnoException;
}
export type Runner = (command: string, args: string[]) => RunResult;

const runProgram: Runner = (command, args) => {
  const r = spawnSync(command, args, { encoding: "utf8" });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "", error: r.error as NodeJS.ErrnoException | undefined };
};

/**
 * Checks with ffprobe (on PATH) that a file holds a video stream, so a broken recording fails
 * here with one line instead of deep inside the renderer.
 */
export function probeVideo(planKey: string, file: string, run: Runner = runProgram): void {
  const r = run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_type", "-of", "csv=p=0", file]);
  if (r.error?.code === "ENOENT") throw new UserError("ffprobe was not found on PATH; install ffmpeg, which includes it");
  if (r.error) throw new UserError(`${planKey}: cannot run ffprobe: ${firstLine(r.error)}`);
  if (r.status !== 0) throw new UserError(`${planKey}: cannot be read as a video: ${firstLine(r.stderr || "ffprobe failed")}`);
  if (!r.stdout.includes("video")) throw new UserError(`${planKey}: has no video stream: ${file}`);
}

/** A run folder older than this is left over from a run that was killed; the next run removes it. */
export const STALE_RUN_MS = 60 * 60 * 1000;

/** The file system calls the sweep needs; tests pass a fake. */
export interface SweepFs {
  existsSync(p: string): boolean;
  readdirSync(p: string): string[];
  statSync(p: string): { isDirectory(): boolean; mtimeMs: number };
  rmSync(p: string, options: { recursive: true; force: true }): void;
}

/**
 * Deletes run folders under `stagedRoot` last changed more than `maxAgeMs` before `now` (left by
 * a hard kill, which skips the normal cleanup). Returns the names removed. Never throws: a folder
 * that cannot be read or removed is left for a later run.
 */
export function sweepStaleRuns(stagedRoot: string, now: number, fs: SweepFs, maxAgeMs: number = STALE_RUN_MS): string[] {
  const removed: string[] = [];
  let names: string[];
  try {
    if (!fs.existsSync(stagedRoot)) return removed;
    names = fs.readdirSync(stagedRoot);
  } catch {
    return removed;
  }
  for (const name of names) {
    const dir = path.join(stagedRoot, name);
    try {
      const stat = fs.statSync(dir);
      if (stat.isDirectory() && now - stat.mtimeMs > maxAgeMs) {
        fs.rmSync(dir, { recursive: true, force: true });
        removed.push(name);
      }
    } catch {
      // Gone already, or not ours to remove.
    }
  }
  return removed;
}

/** A run id that sorts by time and does not collide between parallel runs. */
export function newRunId(now: number = Date.now(), random: number = Math.random()): string {
  return `${now.toString(36)}-${Math.floor(random * 36 ** 6).toString(36).padStart(6, "0")}`;
}

// ---------------------------------------------------------------------------
// Plain-line errors
// ---------------------------------------------------------------------------

/** The first non-empty line of an error's message, without a leading "Error: ". */
export function firstLine(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  const line = text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? "unknown error";
  return line.trim().replace(/^Error:\s*/, "");
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const VIDEO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const PUBLIC_DIR = path.join(VIDEO_ROOT, "public");

function loadValid(args: ReelArgs): { plan: Plan; brand: Brand } {
  const check = runValidate([args.planFile, args.brandFile]);
  if (check.code !== 0) throw new ValidationFailed(check.lines.join("\n"));
  const plan = validatePlan(JSON.parse(readFileSync(args.planFile, "utf8")));
  const brand = validateBrand(JSON.parse(readFileSync(args.brandFile, "utf8")));
  if (!plan.ok || !brand.ok) throw new UserError("plan or brand changed while reading; run again");
  return { plan: plan.value, brand: brand.value };
}

async function render(args: ReelArgs, log: (line: string) => void): Promise<void> {
  sweepStaleRuns(path.join(PUBLIC_DIR, STAGED_DIR), Date.now(), nodeFs);
  const { plan, brand } = loadValid(args);
  if (plan.format === "demo-reel") {
    const bad = firstUnsupportedSource(plan);
    if (bad) throw new UserError(`${UNSUPPORTED_SOURCE_MESSAGE} (${bad})`);
  }
  const totalFrames = secondsToFrames(finishedSeconds(plan), plan.output.fps);
  if (args.frame !== null && args.frame >= totalFrames) {
    throw new UserError(`--frame=${args.frame} is outside the video (frames 0 to ${totalFrames - 1})`);
  }

  const runId = newRunId();
  const runDir = path.join(PUBLIC_DIR, STAGED_DIR, runId);
  const bundleDir = mkdtempSync(path.join(tmpdir(), "reel-bundle-"));
  const cleanup = () => {
    nodeFs.rmSync(runDir, { recursive: true, force: true });
    nodeFs.rmSync(bundleDir, { recursive: true, force: true });
  };
  const onSignal = (signal: NodeJS.Signals) => {
    cleanup();
    process.stderr.write(`error: stopped by ${signal}\n`);
    process.exit(1);
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);

  try {
    const entries = stagingPlan(plan, brand, runId);
    stageFiles(entries, PUBLIC_DIR, nodeFs);
    for (const [id, source] of Object.entries(plan.sources)) {
      if (source.kind !== "image") probeVideo(`sources.${id}.path`, source.path);
    }
    const inputProps = { plan, brand, media: mediaProp(entries) };

    // Loaded here so that argument and file errors never wait for the renderer to load.
    const { bundle } = await import("@remotion/bundler");
    const { renderMedia, renderStill, selectComposition } = await import("@remotion/renderer");

    log("Bundling the templates...");
    const serveUrl = await bundle({
      entryPoint: path.join(VIDEO_ROOT, "src", "index.ts"),
      rootDir: VIDEO_ROOT,
      outDir: bundleDir,
      symlinkPublicDir: true,
      enableCaching: false,
    });
    const browserExecutable = args.browserExecutable ?? undefined;
    const composition = await selectComposition({ serveUrl, id: plan.format, inputProps, browserExecutable, logLevel: "error" });
    const outputLocation = path.resolve(args.out);
    nodeFs.mkdirSync(path.dirname(outputLocation), { recursive: true });

    if (args.kind === "png") {
      log(`Rendering frame ${args.frame} of ${composition.durationInFrames}...`);
      await renderStill({
        composition,
        serveUrl,
        output: outputLocation,
        frame: args.frame ?? 0,
        inputProps,
        browserExecutable,
        logLevel: "error",
      });
    } else {
      log(`Rendering ${composition.durationInFrames} frames...`);
      let lastTenth = -1;
      await renderMedia({
        composition,
        serveUrl,
        codec: "h264",
        audioCodec: "aac",
        enforceAudioTrack: true,
        outputLocation,
        inputProps,
        browserExecutable,
        logLevel: "error",
        onProgress: ({ progress }) => {
          const tenth = Math.floor(progress * 10);
          if (tenth > lastTenth) {
            lastTenth = tenth;
            log(`  ${tenth * 10}%`);
          }
        },
      });
    }
    log(`Wrote ${outputLocation}`);
  } finally {
    cleanup();
    process.removeListener("SIGINT", onSignal);
    process.removeListener("SIGTERM", onSignal);
  }
}

export async function main(argv: readonly string[]): Promise<number> {
  const parsed = parseReelArgs(argv, process.env);
  if (!parsed.ok) {
    process.stderr.write(parsed.line + "\n");
    return 1;
  }
  try {
    await render(parsed.value, (line) => process.stdout.write(line + "\n"));
    return 0;
  } catch (err) {
    if (err instanceof ValidationFailed) {
      // The same lines as npm run validate.
      process.stderr.write(err.message + "\n");
    } else if (err instanceof UserError) {
      process.stderr.write(`error: ${err.message}\n`);
    } else {
      process.stderr.write(`error: render failed: ${firstLine(err)}\n`);
    }
    return 1;
  }
}

const invokedDirectly = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
