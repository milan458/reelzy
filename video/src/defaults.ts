// Default props for the four compositions: one small plan per format, plus one
// brand. Hand-written so the project does not import files from outside video/.
// Each plan is valid for its own format (a test checks this).
import { BrandSchema, PlanSchema } from "./schema";
import type { Brand, FormatId, Plan, PlanInput } from "./schema";

const sources = {
  rec1: {
    path: "/home/claude/video-kit/testdata/rec-01-iphone-web.mp4",
    kind: "screen",
    width: 1206,
    height: 2622,
    duration: 16.34,
    hasAudio: true,
  },
} as const;

const base = {
  version: 1,
  sources,
  captions: { mode: "step" },
  audio: { music: "bed-01", keepSourceAudio: false, sounds: true },
  credit: true,
} as const;

const endCard = { headline: "Sample app", cta: "Try it free", seconds: 2.5 } as const;

const demoReel: PlanInput = {
  ...base,
  format: "demo-reel",
  output: { aspect: "9:16", fps: 30, maxSeconds: 30 },
  hook: { text: "Nine looks, one command each", holdSeconds: 2 },
  scenes: [
    {
      id: "s1",
      source: "rec1",
      start: 1.0,
      end: 4.6,
      beat: "HOOK",
      reason: "Opens on the skills heading scrolling into view, so the first frame is already moving.",
      caption: { text: "Every look is a full recipe", emphasis: "recipe" },
      // The zoom in starts once the hook (2 s) has gone: 1.0 + 2 + 0.8 = 3.8.
      zooms: [{ at: 3.8, hold: 0.8, rect: { x: 0.05, y: 0.32, w: 0.9, h: 0.2 }, scale: 1.5 }],
    },
    {
      id: "s2",
      source: "rec1",
      start: 4.6,
      end: 8.4,
      beat: "STEP",
      reason: "Shows the grid of looks with names, the core of the page.",
      caption: { text: "Pick one and type its name", emphasis: "one" },
      zooms: [{ at: 5.4, hold: 1.8, rect: { x: 0.04, y: 0.2, w: 0.92, h: 0.42 }, scale: 1.8 }],
    },
    {
      id: "s3",
      source: "rec1",
      start: 10.5,
      end: 14.2,
      beat: "PAYOFF",
      reason: "Before and after player: the clearest proof on the page.",
      speed: 1.25,
      caption: { text: "Raw clip in, finished edit out", emphasis: "finished" },
    },
  ],
  endCard,
};

const launchTeaser: PlanInput = {
  ...base,
  format: "launch-teaser",
  output: { aspect: "9:16", fps: 30, maxSeconds: 20 },
  scenes: [
    {
      id: "t1",
      source: "rec1",
      start: 1.0,
      end: 4.0,
      beat: "HOOK",
      reason: "A quick look at the main screen.",
      caption: { text: "Meet Sample app", emphasis: "Sample" },
    },
    {
      id: "t2",
      source: "rec1",
      start: 10.5,
      end: 13.5,
      beat: "PAYOFF",
      reason: "The result, shown clearly.",
      caption: { text: "Out now", emphasis: "now" },
    },
  ],
  endCard,
};

const walkthrough: PlanInput = {
  ...base,
  format: "walkthrough",
  output: { aspect: "16:9", fps: 30, maxSeconds: 60 },
  scenes: [
    {
      id: "w1",
      source: "rec1",
      start: 1.0,
      end: 5.0,
      beat: "STEP",
      reason: "First step of the flow.",
      caption: { text: "Start on the home screen", emphasis: "home" },
    },
    {
      id: "w2",
      source: "rec1",
      start: 5.0,
      end: 9.0,
      beat: "STEP",
      reason: "Second step of the flow.",
      caption: { text: "Choose an option", emphasis: "option" },
    },
    {
      id: "w3",
      source: "rec1",
      start: 10.5,
      end: 14.5,
      beat: "PAYOFF",
      reason: "The finished result.",
      caption: { text: "See the result", emphasis: "result" },
    },
  ],
  endCard,
};

// 6 + 3.8 + 5.8 = 15.6 s, no end card, zoom scales at most 1.5.
const storePreview: PlanInput = {
  ...base,
  format: "store-preview",
  output: { aspect: "9:16", fps: 30, maxSeconds: 30 },
  scenes: [
    {
      id: "p1",
      source: "rec1",
      start: 0,
      end: 6,
      beat: "STEP",
      reason: "Shows the main screen in use.",
      caption: { text: "Everything in one place", emphasis: "one" },
      zooms: [{ at: 2.2, hold: 1.6, rect: { x: 0.05, y: 0.32, w: 0.9, h: 0.2 }, scale: 1.5 }],
    },
    {
      id: "p2",
      source: "rec1",
      start: 6,
      end: 9.8,
      beat: "STEP",
      reason: "Shows the grid of options.",
      caption: { text: "Pick what you need", emphasis: "need" },
    },
    {
      id: "p3",
      source: "rec1",
      start: 10.5,
      end: 16.3,
      beat: "PAYOFF",
      reason: "The finished result.",
      caption: { text: "Done in seconds", emphasis: "seconds" },
    },
  ],
};

const plans: Record<FormatId, PlanInput> = {
  "demo-reel": demoReel,
  "launch-teaser": launchTeaser,
  walkthrough,
  "store-preview": storePreview,
};

export const DEFAULT_PLANS = Object.fromEntries(
  Object.entries(plans).map(([id, plan]) => [id, PlanSchema.parse(plan)]),
) as Record<FormatId, Plan>;

export const DEFAULT_BRAND: Brand = BrandSchema.parse({
  version: 1,
  name: "Sample app",
  tagline: "A placeholder brand for tests",
  colors: { background: "#0B0B10", text: "#FFFFFF", accent: "#7C5CFF", surface: "#1A1A22" },
  fonts: { display: "Inter Tight", body: "Inter" },
  storeUrl: "https://example.com/app",
  handle: "@sampleapp",
});
