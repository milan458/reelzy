import { afterEach, describe, expect, it } from "vitest";
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import * as realFs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  STAGED_DIR,
  USAGE,
  UserError,
  firstLine,
  linkOrCopy,
  mediaProp,
  newRunId,
  parseReelArgs,
  probeVideo,
  stageFiles,
  stagingPlan,
  sweepStaleRuns,
} from "../reel-cli";
import type { RunResult, Runner, StageFs, SweepFs } from "../reel-cli";

const temps: string[] = [];
const tempDir = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "reel-test-"));
  temps.push(dir);
  return dir;
};
afterEach(() => {
  while (temps.length) rmSync(temps.pop()!, { recursive: true, force: true });
});

describe("parseReelArgs", () => {
  it("reads a video render", () => {
    expect(parseReelArgs(["p.json", "b.json", "out/x.mp4"])).toEqual({
      ok: true,
      value: { planFile: "p.json", brandFile: "b.json", out: "out/x.mp4", kind: "mp4", frame: null, browserExecutable: null },
    });
  });
  it("reads a still with its frame and browser", () => {
    const r = parseReelArgs(["p.json", "b.json", "f.PNG", "--frame=20", "--browser-executable=/opt/chrome"]);
    expect(r).toMatchObject({ ok: true, value: { kind: "png", frame: 20, browserExecutable: "/opt/chrome" } });
  });
  it("takes the browser from REMOTION_BROWSER_EXECUTABLE, the flag winning", () => {
    const env = { REMOTION_BROWSER_EXECUTABLE: "/env/chrome" };
    expect(parseReelArgs(["p", "b", "o.mp4"], env)).toMatchObject({ value: { browserExecutable: "/env/chrome" } });
    expect(parseReelArgs(["p", "b", "o.mp4", "--browser-executable=/flag"], env)).toMatchObject({
      value: { browserExecutable: "/flag" },
    });
  });
  it("refuses bad arguments with one line", () => {
    const line = (argv: string[]) => {
      const r = parseReelArgs(argv);
      if (r.ok) throw new Error("expected an error");
      expect(r.line).not.toContain("\n");
      return r.line;
    };
    expect(line(["p", "b"])).toBe(USAGE);
    expect(line(["p", "b", "o.mp4", "extra"])).toBe(USAGE);
    expect(line(["p", "b", "o.mov"])).toContain("must end in .mp4");
    expect(line(["p", "b", "o.png"])).toContain("needs --frame=N");
    expect(line(["p", "b", "o.mp4", "--frame=3"])).toContain("only applies to a .png");
    expect(line(["p", "b", "o.png", "--frame=-1"])).toContain("not a whole number");
    expect(line(["p", "b", "o.png", "--frame=2.5"])).toContain("not a whole number");
    expect(line(["p", "b", "o.mp4", "--fast"])).toContain('unknown option "--fast"');
    expect(line(["p", "b", "o.mp4", "--browser-executable="])).toContain("needs a path");
  });
});

describe("stagingPlan", () => {
  const source = (p: string) => ({ path: p, kind: "screen" as const, width: 1206, height: 2622, duration: 10, hasAudio: false });

  it("names every source and the icon under .staged/<run id>/", () => {
    const entries = stagingPlan({ sources: { rec: source("/a/b/clip.MOV"), rec2: source("/a/x.mp4") } }, { icon: "/a/icon.png" }, "run1");
    expect(entries).toEqual([
      { role: "source", id: "rec", planKey: "sources.rec.path", from: "/a/b/clip.MOV", name: `${STAGED_DIR}/run1/rec.MOV` },
      { role: "source", id: "rec2", planKey: "sources.rec2.path", from: "/a/x.mp4", name: `${STAGED_DIR}/run1/rec2.mp4` },
      { role: "icon", id: "icon", planKey: "icon", from: "/a/icon.png", name: `${STAGED_DIR}/run1/icon.png` },
    ]);
    expect(mediaProp(entries)).toEqual({
      sources: { rec: ".staged/run1/rec.MOV", rec2: ".staged/run1/rec2.mp4" },
      icon: ".staged/run1/icon.png",
    });
  });
  it("leaves out the icon when the brand has none", () => {
    const entries = stagingPlan({ sources: { rec: source("/a.mp4") } }, {}, "r");
    expect(entries.map((e) => e.id)).toEqual(["rec"]);
    expect(mediaProp(entries)).toEqual({ sources: { rec: ".staged/r/rec.mp4" } });
  });
  it("keeps a source called icon apart from the brand icon", () => {
    const entries = stagingPlan({ sources: { icon: source("/a/icon.png.mp4") } }, { icon: "/b/icon.png" }, "r");
    expect(mediaProp(entries)).toEqual({ sources: { icon: ".staged/r/icon.mp4" }, icon: ".staged/r/icon.png" });
  });
  it("keeps file names safe and unique", () => {
    const entries = stagingPlan({ sources: { "../up": source("/a.mp4"), "_._up": source("/b.mp4"), "a b": source("/c.mp4") } }, {}, "r");
    expect(entries.map((e) => e.name)).toEqual([".staged/r/___up.mp4", ".staged/r/___up-2.mp4", ".staged/r/a_b.mp4"]);
    expect(entries.map((e) => e.id)).toEqual(["../up", "_._up", "a b"]);
  });
});

/** A fake file system that records calls and refuses the methods it is told to. */
function fakeFs(refuse: Array<"link" | "symlink" | "copy">, files: string[] = ["/src.mp4"]): StageFs & { calls: string[] } {
  const calls: string[] = [];
  const maybe = (name: "link" | "symlink" | "copy", from: string, to: string) => {
    calls.push(`${name} ${from} ${to}`);
    if (refuse.includes(name)) throw Object.assign(new Error(`${name} refused`), { code: "EPERM" });
  };
  return {
    calls,
    existsSync: (p) => files.includes(p),
    statSync: () => ({ isFile: () => true }),
    mkdirSync: () => undefined,
    linkSync: (a, b) => maybe("link", a, b),
    symlinkSync: (a, b) => maybe("symlink", a, b),
    copyFileSync: (a, b) => maybe("copy", a, b),
    rmSync: () => undefined,
  };
}

describe("linkOrCopy", () => {
  it("hard links first", () => {
    const fs = fakeFs([]);
    expect(linkOrCopy("/src.mp4", "/dst.mp4", fs)).toBe("hardlink");
    expect(fs.calls).toEqual(["link /src.mp4 /dst.mp4"]);
  });
  it("falls back to a symbolic link", () => {
    const fs = fakeFs(["link"]);
    expect(linkOrCopy("/src.mp4", "/dst.mp4", fs)).toBe("symlink");
    expect(fs.calls).toEqual(["link /src.mp4 /dst.mp4", "symlink /src.mp4 /dst.mp4"]);
  });
  it("copies when both links are refused (Windows)", () => {
    const fs = fakeFs(["link", "symlink"]);
    expect(linkOrCopy("/src.mp4", "/dst.mp4", fs)).toBe("copy");
    expect(fs.calls).toHaveLength(3);
  });
  it("hard links on a real disk", () => {
    const dir = tempDir();
    const from = path.join(dir, "a.mp4");
    const to = path.join(dir, "b.mp4");
    writeFileSync(from, "data");
    expect(linkOrCopy(from, to, realFs)).toBe("hardlink");
    expect(statSync(to).ino).toBe(statSync(from).ino);
  });
  it("makes a real symbolic link or copy when hard links fail", () => {
    const dir = tempDir();
    const from = path.join(dir, "a.mp4");
    writeFileSync(from, "data");
    const noLink: StageFs = { ...realFs, linkSync: () => { throw new Error("EXDEV"); } };
    expect(linkOrCopy(from, path.join(dir, "s.mp4"), noLink)).toBe("symlink");
    expect(lstatSync(path.join(dir, "s.mp4")).isSymbolicLink()).toBe(true);
    const noLinks: StageFs = { ...noLink, symlinkSync: () => { throw new Error("EPERM"); } };
    expect(linkOrCopy(from, path.join(dir, "c.mp4"), noLinks)).toBe("copy");
    expect(readFileSync(path.join(dir, "c.mp4"), "utf8")).toBe("data");
  });
});

describe("stageFiles", () => {
  it("stages every file into the public folder", () => {
    const dir = tempDir();
    const src = path.join(dir, "rec.mp4");
    const icon = path.join(dir, "icon.png");
    writeFileSync(src, "video");
    writeFileSync(icon, "png");
    const publicDir = path.join(dir, "public");
    const entries = stagingPlan(
      { sources: { rec: { path: src, kind: "screen", width: 1206, height: 2622, duration: 1, hasAudio: false } } },
      { icon },
      "run9",
    );
    expect(stageFiles(entries, publicDir, realFs)).toEqual(["hardlink", "hardlink"]);
    expect(readFileSync(path.join(publicDir, ".staged", "run9", "rec.mp4"), "utf8")).toBe("video");
    expect(readFileSync(path.join(publicDir, ".staged", "run9", "icon.png"), "utf8")).toBe("png");
  });
  it("names the plan key and the path of a missing file, before staging anything", () => {
    const fs = fakeFs([], ["/here.mp4"]);
    const entries = [
      { role: "source" as const, id: "a", planKey: "sources.a.path", from: "/here.mp4", name: ".staged/r/a.mp4" },
      { role: "source" as const, id: "b", planKey: "sources.b.path", from: "/gone.mp4", name: ".staged/r/b.mp4" },
    ];
    expect(() => stageFiles(entries, "/pub", fs)).toThrow(new UserError("sources.b.path: file not found: /gone.mp4"));
    expect(fs.calls).toEqual([]);
  });
  it("leaves no file behind in a temp public folder when nothing exists", () => {
    const dir = tempDir();
    const entries = [{ role: "source" as const, id: "a", planKey: "sources.a.path", from: path.join(dir, "nope.mp4"), name: ".staged/r/a.mp4" }];
    expect(() => stageFiles(entries, path.join(dir, "public"), realFs)).toThrow(/sources\.a\.path: file not found/);
    expect(existsSync(path.join(dir, "public"))).toBe(false);
  });
});

describe("helpers", () => {
  it("firstLine keeps one plain line", () => {
    expect(firstLine(new Error("Error: boom\n    at x (y.js:1:1)"))).toBe("boom");
    expect(firstLine("\n\nsecond")).toBe("second");
    expect(firstLine(new Error(""))).toBe("unknown error");
  });
  it("newRunId is file-name safe and differs per call", () => {
    expect(newRunId(0, 0)).toBe("0-000000");
    expect(newRunId()).toMatch(/^[0-9a-z]+-[0-9a-z]{6}$/);
    expect(newRunId(1, 0.1)).not.toBe(newRunId(1, 0.2));
  });
});

describe("probeVideo", () => {
  const runner = (r: Partial<RunResult>): Runner => () => ({ status: 0, stdout: "", stderr: "", ...r });
  it("accepts a file with a video stream", () => {
    expect(() => probeVideo("sources.rec.path", "/a.mp4", runner({ stdout: "video\n" }))).not.toThrow();
  });
  it("names the plan key when ffprobe cannot read the file", () => {
    const r = runner({ status: 1, stderr: "[mov] moov atom not found\n/a.mp4: Invalid data found when processing input\n" });
    expect(() => probeVideo("sources.rec.path", "/a.mp4", r)).toThrow(
      new UserError("sources.rec.path: cannot be read as a video: [mov] moov atom not found"),
    );
  });
  it("refuses a file without a video stream", () => {
    expect(() => probeVideo("sources.rec.path", "/a.m4a", runner({ stdout: "" }))).toThrow(/has no video stream: \/a\.m4a/);
  });
  it("says so when ffprobe is missing", () => {
    const missing = runner({ status: null, error: Object.assign(new Error("spawn ffprobe ENOENT"), { code: "ENOENT" }) });
    expect(() => probeVideo("sources.rec.path", "/a.mp4", missing)).toThrow(/ffprobe was not found on PATH/);
  });
  it("reads a real file with the ffprobe on PATH", () => {
    const dir = tempDir();
    const bad = path.join(dir, "bad.mp4");
    writeFileSync(bad, "not a video");
    expect(() => probeVideo("sources.x.path", bad)).toThrow(/^sources\.x\.path: cannot be read as a video: /);
  });
});

describe("sweepStaleRuns", () => {
  const HOUR = 60 * 60 * 1000;
  const NOW = 1_800_000_000_000;

  /** A fake staged folder: name to [isDirectory, mtimeMs]. */
  function fakeSweepFs(entries: Record<string, [boolean, number]>, opts: { missing?: boolean; failRm?: string } = {}) {
    const removed: string[] = [];
    const fs: SweepFs = {
      existsSync: () => !opts.missing,
      readdirSync: () => Object.keys(entries),
      statSync: (p) => {
        const [dir, mtimeMs] = entries[path.basename(p)]!;
        return { isDirectory: () => dir, mtimeMs };
      },
      rmSync: (p) => {
        if (path.basename(p) === opts.failRm) throw new Error("EBUSY");
        removed.push(path.basename(p));
      },
    };
    return { fs, removed };
  }

  it("removes run folders older than an hour and keeps newer ones and files", () => {
    const { fs, removed } = fakeSweepFs({
      old: [true, NOW - HOUR - 1],
      edge: [true, NOW - HOUR],
      fresh: [true, NOW - 5000],
      "note.txt": [false, NOW - 10 * HOUR],
    });
    expect(sweepStaleRuns("/pub/.staged", NOW, fs)).toEqual(["old"]);
    expect(removed).toEqual(["old"]);
  });
  it("does nothing when the staged folder is absent", () => {
    const { fs, removed } = fakeSweepFs({ old: [true, 0] }, { missing: true });
    expect(sweepStaleRuns("/pub/.staged", NOW, fs)).toEqual([]);
    expect(removed).toEqual([]);
  });
  it("skips a folder it cannot remove and carries on", () => {
    const { fs } = fakeSweepFs({ a: [true, 0], b: [true, 0] }, { failRm: "a" });
    expect(sweepStaleRuns("/pub/.staged", NOW, fs)).toEqual(["b"]);
  });
  it("works on a real disk", () => {
    const root = path.join(tempDir(), ".staged");
    realFs.mkdirSync(path.join(root, "old"), { recursive: true });
    realFs.mkdirSync(path.join(root, "new"), { recursive: true });
    writeFileSync(path.join(root, "old", "rec.mp4"), "x");
    const twoHoursAgo = new Date(Date.now() - 2 * HOUR);
    realFs.utimesSync(path.join(root, "old"), twoHoursAgo, twoHoursAgo);
    expect(sweepStaleRuns(root, Date.now(), realFs)).toEqual(["old"]);
    expect(realFs.readdirSync(root)).toEqual(["new"]);
  });
});
