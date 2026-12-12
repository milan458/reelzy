// npm run validate -- <plan.json> [brand.json]
// Prints OK and the finished length, or one line per error. Exits 1 on any error.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { finishedSeconds, validateBrand, validatePlan } from "./schema";
import type { ValidationError } from "./schema";

export interface CliResult {
  lines: string[];
  code: number;
}

type Loaded = { ok: true; data: unknown } | { ok: false; line: string };

function loadJson(file: string, what: string): Loaded {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    const reason =
      code === "ENOENT" ? "no such file" : code === "EISDIR" ? "it is a folder" : code === "EACCES" ? "permission denied" : "it cannot be read";
    return { ok: false, line: `error: cannot read ${what} file "${file}": ${reason}` };
  }
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch (e) {
    return { ok: false, line: `error: ${what} file "${file}" is not valid JSON: ${(e as Error).message}` };
  }
}

const asLines = (file: string, errors: ValidationError[]) => errors.map((e) => `${file}: ${e.path}: ${e.message}`);

export function runValidate(args: string[]): CliResult {
  const [planFile, brandFile, extra] = args;
  if (!planFile || extra !== undefined) {
    return { lines: ["usage: npm run validate -- <plan.json> [brand.json]"], code: 1 };
  }

  const errors: string[] = [];
  let length: number | null = null;

  const plan = loadJson(planFile, "plan");
  if (!plan.ok) {
    errors.push(plan.line);
  } else {
    const result = validatePlan(plan.data);
    if (result.ok) length = finishedSeconds(result.value);
    else errors.push(...asLines(planFile, result.errors));
  }

  if (brandFile) {
    const brand = loadJson(brandFile, "brand");
    if (!brand.ok) {
      errors.push(brand.line);
    } else {
      const result = validateBrand(brand.data);
      if (!result.ok) errors.push(...asLines(brandFile, result.errors));
    }
  }

  if (errors.length > 0) return { lines: errors, code: 1 };
  return { lines: ["OK", `Finished length: ${length!.toFixed(2)} s`], code: 0 };
}

const invokedDirectly = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  const { lines, code } = runValidate(process.argv.slice(2));
  const out = lines.join("\n") + "\n";
  if (code === 0) process.stdout.write(out);
  else process.stderr.write(out);
  process.exitCode = code;
}
