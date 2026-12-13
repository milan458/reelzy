import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeZip } from "./zip.ts";

export const PLACEHOLDER_TEXT = "Placeholder. The reelzy pack ships on 27 Dec 2026.";

const here = dirname(fileURLToPath(import.meta.url));

export function writePlaceholder(target = join(here, "..", "private", "reelzy-pack.zip")): string {
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, makeZip([{ name: "README.txt", data: Buffer.from(PLACEHOLDER_TEXT, "utf8") }]));
  return target;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(`Wrote ${writePlaceholder()}`);
}
