import { spawn } from "node:child_process";
import { UserError } from "./errors";

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Runs a program without a shell and collects its output. A missing program
 * becomes a UserError naming it, so callers need no ENOENT handling.
 */
export function run(program: string, args: string[], installHint?: string): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", (e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") {
        reject(new UserError(`${program} not found${installHint ? `. ${installHint}` : ""}`));
      } else {
        reject(new UserError(`could not run ${program}: ${e.message}`));
      }
    });
    child.on("close", (code) => {
      resolve({
        code: code ?? -1,
        stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8"),
      });
    });
  });
}

export const FFMPEG_HINT = "Install ffmpeg (for example `brew install ffmpeg` on macOS) and make sure ffmpeg and ffprobe are on PATH";

export function lastLine(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return lines[lines.length - 1] ?? "no output";
}
