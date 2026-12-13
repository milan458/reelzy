import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Where the bundled pack may sit: Netlify's task root, the working folder, or the source tree. */
function candidates(): string[] {
  const here = dirname(fileURLToPath(import.meta.url));
  const list = [
    join(process.cwd(), "private", "reelzy-pack.zip"),
    join(here, "..", "..", "private", "reelzy-pack.zip"),
    join(here, "private", "reelzy-pack.zip"),
  ];
  const root = process.env.LAMBDA_TASK_ROOT;
  if (root) list.unshift(join(root, "private", "reelzy-pack.zip"));
  return list;
}

export function readPack(): Buffer | null {
  for (const path of candidates()) {
    if (existsSync(path)) return readFileSync(path);
  }
  return null;
}
