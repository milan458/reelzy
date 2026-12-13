// Zod schemas for plan.json and brand.json, as specified in docs/plan-format.md (v1).
// This module must not import Remotion: the validate CLI and the tests load it on its own.
import { z } from "zod";
import { durationSeconds } from "./motion-data";

// ---------------------------------------------------------------------------
// Constants taken from the format document
// ---------------------------------------------------------------------------

export const FORMAT_IDS = ["demo-reel", "launch-teaser", "walkthrough", "store-preview"] as const;
export type FormatId = (typeof FORMAT_IDS)[number];

export const ASPECTS = ["9:16", "16:9", "1:1"] as const;
export const BEATS = ["HOOK", "STEP", "PAYOFF", "CTA"] as const;
export const SOURCE_KINDS = ["screen", "camera", "image"] as const;
export const CAPTION_MODES = ["step", "speech", "none"] as const;

export const FONT_LIST = [
  "Inter",
  "Inter Tight",
  "Manrope",
  "DM Sans",
  "Space Grotesk",
  "Sora",
  "Bebas Neue",
  "Instrument Serif",
] as const;
export type FontName = (typeof FONT_LIST)[number];

/** Smallest scene length in seconds, measured after speed. */
export const MIN_SCENE_SECONDS = 0.8;
/** Longest a scene on an image source can stay on screen, in seconds. */
export const IMAGE_MAX_SECONDS = 8;
export const MIN_CONTRAST_RATIO = 4.5;
export const MIN_DEMO_REEL_SECONDS = 8;
export const STORE_PREVIEW_MIN_SECONDS = 15;
export const STORE_PREVIEW_MAX_SECONDS = 30;
export const STORE_PREVIEW_MAX_ZOOM_SCALE = 1.5;

/** Apple's accepted app preview sizes, used by store-preview instead (docs/plan-format.md, Output). */
export const STORE_PREVIEW_SIZES: Partial<Record<(typeof ASPECTS)[number], { width: number; height: number }>> = {
  "9:16": { width: 886, height: 1920 },
  "16:9": { width: 1920, height: 886 },
};

/** Pixel sizes per aspect (docs/plan-format.md, Output). */
export const ASPECT_SIZES: Record<(typeof ASPECTS)[number], { width: number; height: number }> = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
};

// Tolerance for floating point comparisons on seconds and normalised values.
const EPS = 1e-9;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Number shown in a message: at most 3 decimals, no trailing zeros. */
const n = (value: number): string => String(Number(value.toFixed(3)));

const isAbsolutePath = (p: string): boolean => /^(\/|[A-Za-z]:[\\/])/.test(p);

const absolutePath = (extension?: RegExp, extensionWords?: string) =>
  z.string().superRefine((value, ctx) => {
    if (!isAbsolutePath(value)) {
      ctx.addIssue({
        code: "custom",
        message: `"${value}" is not an absolute path; file paths must start with / (or a drive letter)`,
      });
      return;
    }
    if (extension && !extension.test(value)) {
      ctx.addIssue({
        code: "custom",
        message: `"${value}" must be ${extensionWords ?? "a different file type"}`,
      });
    }
  });

const hexColor = z.string().superRefine((value, ctx) => {
  if (!/^#[0-9a-fA-F]{6}$/.test(value)) {
    ctx.addIssue({
      code: "custom",
      message: `"${value}" is not a hex colour; use the form #RRGGBB`,
    });
  }
});

const num = () => z.number();

// ---------------------------------------------------------------------------
// plan.json
// ---------------------------------------------------------------------------

const OutputSchema = z
  .object({
    aspect: z.enum(ASPECTS),
    fps: z.literal(30),
    maxSeconds: num().min(5).max(90),
  })
  .strict();

const SourceSchema = z
  .object({
    path: absolutePath(),
    kind: z.enum(SOURCE_KINDS),
    width: num().int().positive(),
    height: num().int().positive(),
    duration: num().min(0),
    hasAudio: z.boolean(),
  })
  .strict()
  .superRefine((source, ctx) => {
    if (source.kind === "image" && source.duration !== 0) {
      ctx.addIssue({
        code: "custom",
        path: ["duration"],
        message: `${n(source.duration)} is not 0; an image source has duration 0`,
      });
    }
  });

const HookSchema = z
  .object({
    text: z.string().min(1).max(48).superRefine((text, ctx) => {
      if (/[\r\n]/.test(text)) {
        ctx.addIssue({ code: "custom", message: "hook text must not contain line breaks" });
      }
      const words = text.split(/\s+/).filter((w) => w.length > 0).length;
      if (words > 8) {
        ctx.addIssue({
          code: "custom",
          message: `hook text has ${words} words; the limit is 8`,
        });
      }
    }),
    holdSeconds: num().min(1.2).max(3).default(2),
  })
  .strict();

const RectSchema = z
  .object({
    x: num().min(0).max(1),
    y: num().min(0).max(1),
    w: num().min(0.08).max(1),
    h: num().min(0.08).max(1),
  })
  .strict();

const ZoomSchema = z
  .object({
    at: num().min(0),
    hold: num().min(0.6).max(6),
    rect: RectSchema,
    scale: num().min(1.25).max(3.5).default(1.8),
  })
  .strict();

const CaptionSchema = z
  .object({
    text: z.string().min(1).max(56),
    emphasis: z.string().min(1).optional(),
  })
  .strict()
  .superRefine((caption, ctx) => {
    if (caption.emphasis === undefined) return;
    let count = 0;
    for (let i = caption.text.indexOf(caption.emphasis); i !== -1; i = caption.text.indexOf(caption.emphasis, i + 1)) {
      count += 1;
    }
    if (count === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["emphasis"],
        message: `"${caption.emphasis}" is missing from the caption text "${caption.text}"; it must appear exactly once`,
      });
    } else if (count > 1) {
      ctx.addIssue({
        code: "custom",
        path: ["emphasis"],
        message: `"${caption.emphasis}" appears ${count} times in the caption text "${caption.text}"; it must appear exactly once`,
      });
    }
  });

const SceneObjectSchema = z
  .object({
    id: z.string().min(1),
    source: z.string().min(1),
    start: num().min(0),
    end: num().min(0),
    beat: z.enum(BEATS),
    reason: z.string().min(1),
    speed: num().min(1).max(3).default(1),
    caption: CaptionSchema.optional(),
    zooms: z.array(ZoomSchema).max(3).optional(),
  })
  .strict();

const SceneSchema = SceneObjectSchema.superRefine((scene, ctx) => {
  const add = (path: (string | number)[], message: string) =>
    ctx.addIssue({ code: "custom", path, message });

  if (scene.end <= scene.start) {
    add(["end"], `${n(scene.end)} is not after the scene start (${n(scene.start)})`);
  } else {
    const shown = (scene.end - scene.start) / scene.speed;
    if (shown < MIN_SCENE_SECONDS - EPS) {
      add(
        ["end"],
        `scene lasts ${n(shown)} s after speed (${n(scene.end - scene.start)} s of source at speed ${n(scene.speed)}); the minimum is ${MIN_SCENE_SECONDS} s`,
      );
    }
  }

  const zooms = scene.zooms ?? [];
  zooms.forEach((zoom, i) => {
    const zp = (key: string) => ["zooms", i, key];
    if (zoom.at < scene.start - EPS) {
      add(zp("at"), `${n(zoom.at)} is before the scene starts (${n(scene.start)})`);
    } else if (zoom.at > scene.end + EPS) {
      add(zp("at"), `${n(zoom.at)} is after the scene ends (${n(scene.end)})`);
    } else if (zoom.at + zoom.hold > scene.end + EPS) {
      add(
        zp("hold"),
        `at ${n(zoom.at)} + hold ${n(zoom.hold)} = ${n(zoom.at + zoom.hold)} is after the scene ends (${n(scene.end)})`,
      );
    }

    const prev = i > 0 ? zooms[i - 1] : undefined;
    if (prev) {
      if (zoom.at < prev.at - EPS) {
        add(zp("at"), `${n(zoom.at)} comes before the previous zoom's at (${n(prev.at)}); zooms must be ordered by at`);
      } else if (zoom.at < prev.at + prev.hold - EPS) {
        add(
          zp("at"),
          `zoom starts at ${n(zoom.at)} but the previous zoom is held until ${n(prev.at + prev.hold)}; zooms must not overlap`,
        );
      }
    }

    const { x, y, w, h } = zoom.rect;
    if (x + w > 1 + EPS) {
      add(["zooms", i, "rect", "w"], `rect runs outside the frame: x ${n(x)} + w ${n(w)} = ${n(x + w)}, which is more than 1`);
    }
    if (y + h > 1 + EPS) {
      add(["zooms", i, "rect", "h"], `rect runs outside the frame: y ${n(y)} + h ${n(h)} = ${n(y + h)}, which is more than 1`);
    }
  });
});

const CaptionsSchema = z
  .object({
    mode: z.enum(CAPTION_MODES),
    transcript: absolutePath().optional(),
  })
  .strict()
  .superRefine((captions, ctx) => {
    if (captions.mode === "speech" && captions.transcript === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["transcript"],
        message: 'is required when captions.mode is "speech"; give the absolute path to the transcript file',
      });
    }
  });

const AudioSchema = z
  .object({
    music: z.string().min(1).nullable(),
    keepSourceAudio: z.boolean().default(false),
    sounds: z.boolean().default(true),
  })
  .strict();

const EndCardSchema = z
  .object({
    headline: z.string().min(1).max(40),
    cta: z.string().min(1).max(32),
    seconds: num().min(1.5).max(4).default(2.5),
  })
  .strict();

const PlanObjectSchema = z
  .object({
    version: z.literal(1),
    format: z.enum(FORMAT_IDS),
    output: OutputSchema,
    sources: z.record(z.string(), SourceSchema),
    hook: HookSchema.optional(),
    scenes: z.array(SceneSchema).min(1).max(12),
    captions: CaptionsSchema,
    audio: AudioSchema,
    endCard: EndCardSchema.optional(),
    credit: z.boolean().default(true),
  })
  .strict();

type PlanShape = z.output<typeof PlanObjectSchema>;

/** Finished length in seconds: every scene after speed, plus the end card. */
export function finishedSeconds(plan: Pick<PlanShape, "scenes" | "endCard">): number {
  const scenes = plan.scenes.reduce((sum, s) => sum + (s.end - s.start) / s.speed, 0);
  return scenes + (plan.endCard?.seconds ?? 0);
}

export interface Span {
  startSeconds: number;
  durationSeconds: number;
}

/** Where each scene, and then the end card, sits on the finished timeline. */
export function timelineSpans(plan: Pick<PlanShape, "scenes" | "endCard">): {
  scenes: Span[];
  endCard: Span | null;
} {
  let cursor = 0;
  const scenes = plan.scenes.map((s) => {
    const durationSeconds = (s.end - s.start) / s.speed;
    const span = { startSeconds: cursor, durationSeconds };
    cursor += durationSeconds;
    return span;
  });
  const endCard = plan.endCard ? { startSeconds: cursor, durationSeconds: plan.endCard.seconds } : null;
  return { scenes, endCard };
}

/** Pixel size of the finished video. */
export function outputSize(plan: Pick<PlanShape, "output" | "format">): { width: number; height: number } {
  if (plan.format === "store-preview") {
    const size = STORE_PREVIEW_SIZES[plan.output.aspect];
    if (!size) throw new Error(`a store-preview cannot use the "${plan.output.aspect}" aspect`);
    return size;
  }
  return ASPECT_SIZES[plan.output.aspect];
}

/**
 * Whole-plan rule 6: a plan is rendered only by the template named in its format.
 * Returns an error message, or null when the plan and the template match.
 */
export function formatMismatch(plan: { format: string }, templateId: string): string | null {
  if (plan.format === templateId) return null;
  return `plan format "${plan.format}" cannot be rendered by the "${templateId}" template`;
}

/**
 * The earliest zoom.at (source seconds) in a demo-reel's first scene whose zoom in starts once the
 * hook is gone, rounded up to the 3 decimals messages show.
 */
export function earliestZoomAt(scene: { start: number; speed: number }, hookSeconds: number, zoomInSeconds: number): number {
  const exact = scene.start + scene.speed * (hookSeconds + zoomInSeconds);
  return Math.ceil(exact * 1000 - 1e-6) / 1000;
}

export const PlanSchema = PlanObjectSchema.superRefine((plan, ctx) => {
  const add = (path: (string | number)[], message: string) =>
    ctx.addIssue({ code: "custom", path, message });

  // Rule 3: unique ids and known sources, plus scene ranges against the source.
  const firstIndexOfId = new Map<string, number>();
  plan.scenes.forEach((scene, i) => {
    const earlier = firstIndexOfId.get(scene.id);
    if (earlier !== undefined) {
      add(["scenes", i, "id"], `"${scene.id}" is already used by scenes[${earlier}]; scene ids must be unique`);
    } else {
      firstIndexOfId.set(scene.id, i);
    }

    const source = plan.sources[scene.source];
    if (!source) {
      const known = Object.keys(plan.sources).join(", ");
      add(["scenes", i, "source"], `"${scene.source}" is not in sources (known sources: ${known})`);
    } else if (source.kind === "image") {
      // An image has no timeline: start is 0 and end is the seconds on screen.
      if (scene.start !== 0) {
        add(["scenes", i, "start"], `${n(scene.start)} is not 0; a scene on an image source starts at 0`);
      }
      if (scene.end > IMAGE_MAX_SECONDS + EPS) {
        add(["scenes", i, "end"], `${n(scene.end)} is above ${IMAGE_MAX_SECONDS} s, the longest a scene on an image source can stay on screen`);
      }
      if (scene.speed !== 1) {
        add(["scenes", i, "speed"], `${n(scene.speed)} is not 1; a scene on an image source must not set a speed`);
      }
    } else if (scene.end > source.duration + EPS) {
      add(["scenes", i, "end"], `${n(scene.end)} is after the source ends (${n(source.duration)})`);
    }
  });

  if (Object.keys(plan.sources).length === 0) {
    add(["sources"], "has no entries; at least one source is required");
  }

  const total = finishedSeconds(plan);

  // Rule 1
  if (total > plan.output.maxSeconds + EPS) {
    add(
      ["output", "maxSeconds"],
      `finished length ${n(total)} s is over the maximum (${n(plan.output.maxSeconds)} s)`,
    );
  }

  // Rule 2
  if (plan.format === "demo-reel") {
    if (!plan.hook) add(["hook"], "is required for a demo-reel");
    if (plan.scenes.length < 2) {
      add(["scenes"], `a demo-reel needs at least 2 scenes but has ${plan.scenes.length}`);
    }
    if (total < MIN_DEMO_REEL_SECONDS - EPS) {
      add(["scenes"], `finished length ${n(total)} s is under the ${MIN_DEMO_REEL_SECONDS} s a demo-reel needs`);
    }
    if (plan.output.aspect !== "9:16") {
      add(["output", "aspect"], `"${plan.output.aspect}" is not allowed for a demo-reel; v1 allows only "9:16"`);
    }
    // The hook has no backing: no zoom in the first scene may start zooming in while it is shown.
    const first = plan.scenes[0];
    if (plan.hook && first) {
      const zoomIn = durationSeconds("zoomIn");
      const hold = plan.hook.holdSeconds;
      (first.zooms ?? []).forEach((zoom, i) => {
        const inStart = (zoom.at - first.start) / first.speed - zoomIn;
        if (inStart < hold - EPS) {
          add(
            ["scenes", 0, "zooms", i, "at"],
            `${n(zoom.at)} zooms in while the hook is on screen; use ${n(earliestZoomAt(first, hold, zoomIn))} or later, or remove the zoom`,
          );
        }
      });
    }
  }

  // Rule 4
  if (plan.captions.mode === "step" && !plan.scenes.some((s) => s.caption)) {
    add(["captions", "mode"], 'is "step" but no scene has a caption; give at least one scene a caption');
  }

  // Rule 5
  if (plan.format === "store-preview") {
    if (total < STORE_PREVIEW_MIN_SECONDS - EPS || total > STORE_PREVIEW_MAX_SECONDS + EPS) {
      add(
        ["scenes"],
        `finished length ${n(total)} s is outside the ${STORE_PREVIEW_MIN_SECONDS} to ${STORE_PREVIEW_MAX_SECONDS} s a store-preview needs`,
      );
    }
    if (plan.endCard) add(["endCard"], "a store-preview must not have an end card; remove it");
    if (plan.output.aspect === "1:1") {
      add(["output", "aspect"], `"1:1" is not allowed for a store-preview; use "9:16" or "16:9"`);
    }
    plan.scenes.forEach((scene, i) => {
      (scene.zooms ?? []).forEach((zoom, j) => {
        if (zoom.scale > STORE_PREVIEW_MAX_ZOOM_SCALE + EPS) {
          add(
            ["scenes", i, "zooms", j, "scale"],
            `${n(zoom.scale)} is above ${STORE_PREVIEW_MAX_ZOOM_SCALE}, the largest zoom a store-preview allows`,
          );
        }
      });
    });
  }
});

export type Plan = z.output<typeof PlanSchema>;
export type PlanInput = z.input<typeof PlanSchema>;
export type Scene = Plan["scenes"][number];
export type Zoom = NonNullable<Scene["zooms"]>[number];

// ---------------------------------------------------------------------------
// brand.json
// ---------------------------------------------------------------------------

const fontName = z.enum(FONT_LIST);

/** WCAG relative luminance of a #RRGGBB colour. */
function luminance(hex: string): number {
  const channel = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** WCAG contrast ratio between two #RRGGBB colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export const BrandSchema = z
  .object({
    version: z.literal(1),
    name: z.string().min(1).max(30),
    tagline: z.string().max(60).optional(),
    icon: absolutePath(/\.png$/i, "a .png file").optional(),
    logo: absolutePath(/\.(png|svg)$/i, "a .png or .svg file").optional(),
    colors: z
      .object({
        background: hexColor,
        text: hexColor,
        accent: hexColor,
        surface: hexColor.optional(),
      })
      .strict(),
    fonts: z.object({ display: fontName, body: fontName }).strict(),
    storeUrl: z
      .string()
      .superRefine((value, ctx) => {
        let ok = false;
        try {
          ok = new URL(value).protocol === "https:";
        } catch {
          ok = false;
        }
        if (!ok) {
          ctx.addIssue({ code: "custom", message: `"${value}" is not an https URL` });
        }
      })
      .optional(),
    handle: z
      .string()
      .superRefine((value, ctx) => {
        if (!/^@.+/.test(value)) {
          ctx.addIssue({ code: "custom", message: `"${value}" is not a handle; it must start with @` });
        }
      })
      .optional(),
  })
  .strict()
  .superRefine((brand, ctx) => {
    const { background, text } = brand.colors;
    if (HEX.test(background) && HEX.test(text)) {
      const ratio = contrastRatio(background, text);
      if (ratio < MIN_CONTRAST_RATIO) {
        // Floor, so a ratio of 4.499 is never shown as 4.5.
        const shown = (Math.floor(ratio * 100) / 100).toFixed(2);
        ctx.addIssue({
          code: "custom",
          path: ["colors", "text"],
          message: `text colour ${text} on background ${background} has contrast ${shown}:1; at least ${MIN_CONTRAST_RATIO}:1 is required`,
        });
      }
    }
  });

export type Brand = z.output<typeof BrandSchema>;
export type BrandInput = z.input<typeof BrandSchema>;

// ---------------------------------------------------------------------------
// Validation entry points
// ---------------------------------------------------------------------------

export interface ValidationError {
  /** For example `scenes[2].zooms[0].at`. Empty-root problems use `(file)`. */
  path: string;
  message: string;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: ValidationError[] };

export function pathToString(path: (string | number)[]): string {
  if (path.length === 0) return "(file)";
  let out = "";
  for (const part of path) {
    if (typeof part === "number") out += `[${part}]`;
    else out += out === "" ? part : `.${part}`;
  }
  return out;
}

function valueAt(root: unknown, path: (string | number)[]): unknown {
  let cur: unknown = root;
  for (const part of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string | number, unknown>)[part];
  }
  return cur;
}

function show(value: unknown): string {
  if (value === undefined) return "nothing";
  if (typeof value === "string") return `"${value.length > 60 ? value.slice(0, 57) + "..." : value}"`;
  if (typeof value === "number") return n(value);
  if (value === null) return "null";
  if (Array.isArray(value)) return `an array of ${value.length}`;
  if (typeof value === "object") return "an object";
  return String(value);
}

type Issue = z.core.$ZodIssue;

function describeIssue(issue: Issue, input: unknown, path: (string | number)[]): string {
  const value = valueAt(input, path);
  switch (issue.code) {
    case "invalid_type":
      if (value === undefined) return `is required (expected ${issue.expected})`;
      return `expected ${issue.expected} but got ${show(value)}`;
    case "invalid_value":
      if (issue.values.length === 1) return `must be ${show(issue.values[0])} but is ${show(value)}`;
      return `${show(value)} is not allowed; use one of: ${issue.values.join(", ")}`;
    case "too_small": {
      if (issue.origin === "string") {
        const len = typeof value === "string" ? value.length : 0;
        return len === 0
          ? `is empty; at least ${issue.minimum} character${issue.minimum === 1 ? "" : "s"} required`
          : `${show(value)} has ${len} characters; at least ${issue.minimum} required`;
      }
      if (issue.origin === "array") {
        const len = Array.isArray(value) ? value.length : 0;
        return `has ${len} item${len === 1 ? "" : "s"}; at least ${issue.minimum} required`;
      }
      return issue.inclusive
        ? `${show(value)} is below the minimum of ${issue.minimum}`
        : `${show(value)} must be greater than ${issue.minimum}`;
    }
    case "too_big": {
      if (issue.origin === "string") {
        const len = typeof value === "string" ? value.length : 0;
        return `${show(value)} has ${len} characters; the limit is ${issue.maximum}`;
      }
      if (issue.origin === "array") {
        const len = Array.isArray(value) ? value.length : 0;
        return `has ${len} items; the limit is ${issue.maximum}`;
      }
      return issue.inclusive
        ? `${show(value)} is above the maximum of ${issue.maximum}`
        : `${show(value)} must be less than ${issue.maximum}`;
    }
    case "not_multiple_of":
      return `${show(value)} must be a multiple of ${issue.divisor}`;
    default:
      return issue.message;
  }
}

/** Turns zod issues into `{path, message}` pairs in plain words. */
export function formatIssues(issues: Issue[], input: unknown): ValidationError[] {
  const out: ValidationError[] = [];
  for (const issue of issues) {
    const path = issue.path.map((p) => (typeof p === "symbol" ? String(p) : p));
    if (issue.code === "unrecognized_keys") {
      for (const key of issue.keys) {
        out.push({
          path: pathToString([...path, key]),
          message: `unknown key "${key}"; remove it or fix the spelling`,
        });
      }
      continue;
    }
    out.push({ path: pathToString(path), message: describeIssue(issue, input, path) });
  }
  return out;
}

function run<T>(schema: z.ZodType<T>, input: unknown): ValidationResult<T> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, errors: formatIssues(result.error.issues, input) };
}

// ---------------------------------------------------------------------------
// Render props (not part of plan.json): staged files, set by `npm run reel`
// ---------------------------------------------------------------------------

/** File names under public/: one per source id, and the brand icon apart so ids can never clash with it. */
export const MediaSchema = z
  .object({
    sources: z.record(z.string(), z.string()),
    icon: z.string().optional(),
  })
  .strict();
export type Media = z.output<typeof MediaSchema>;

export function validatePlan(plan: unknown): ValidationResult<Plan> {
  return run<Plan>(PlanSchema, plan);
}

export function validateBrand(brand: unknown): ValidationResult<Brand> {
  return run<Brand>(BrandSchema, brand);
}
