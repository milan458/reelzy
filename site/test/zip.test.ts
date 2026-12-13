import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { crc32, makeZip } from "../scripts/zip.ts";
import { PLACEHOLDER_TEXT, writePlaceholder } from "../scripts/make-placeholder.ts";

describe("zip writer", () => {
  it("computes the standard CRC-32 check value", () => {
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
  });

  it("writes a central directory that lists README.txt with the exact text", () => {
    const zip = makeZip([{ name: "README.txt", data: Buffer.from(PLACEHOLDER_TEXT) }]);
    const end = zip.length - 22;
    expect(zip.readUInt32LE(end)).toBe(0x06054b50);
    expect(zip.readUInt16LE(end + 10)).toBe(1);
    const dir = zip.readUInt32LE(end + 16);
    expect(zip.readUInt32LE(dir)).toBe(0x02014b50);
    const nameLen = zip.readUInt16LE(dir + 28);
    expect(zip.subarray(dir + 46, dir + 46 + nameLen).toString()).toBe("README.txt");
    const localAt = zip.readUInt32LE(dir + 42);
    const size = zip.readUInt32LE(localAt + 18);
    const start = localAt + 30 + zip.readUInt16LE(localAt + 26);
    expect(zip.subarray(start, start + size).toString()).toBe("Placeholder. The reelzy pack ships on 27 Dec 2026.");
  });

  it("produces a file that unzip accepts, and the committed placeholder matches", () => {
    const dir = mkdtempSync(join(tmpdir(), "reelzy-zip-"));
    try {
      const file = writePlaceholder(join(dir, "pack.zip"));
      expect(execFileSync("unzip", ["-t", file]).toString()).toContain("No errors detected");
      expect(execFileSync("unzip", ["-p", file, "README.txt"]).toString()).toBe(
        "Placeholder. The reelzy pack ships on 27 Dec 2026.",
      );
      expect(readFileSync(file).equals(readFileSync(join(__dirname, "..", "private", "reelzy-pack.zip")))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
