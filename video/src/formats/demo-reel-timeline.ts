// Pure timing and geometry for the Screen demo reel (docs/look-sheet-demo-reel.md).
// No React. The DemoReel component only reads what this module computes.
import { buildSceneCamera, cameraAt, isCameraMoving, zoomInStarts } from "../camera/camera";
import type { CameraState, CameraTimeline, CameraZoom } from "../camera/camera";
import { MOTION_DISTANCES, durationFrames, secondsToFrames } from "../motion";
import { progress } from "../parts/anim";
import { phoneGeometry } from "../parts/DeviceFrame";
import type { PhoneGeometry } from "../parts/DeviceFrame";
import { endCardTimings, hookTimings } from "../parts/timing";
import { finishedSeconds, timelineSpans } from "../schema";
import type { Plan, Scene } from "../schema";
import { CANVAS, LAYOUT } from "../theme";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Share of the source height hidden at the top of a portrait phone recording (decided by Milan). */
export const STATUS_BAR_CROP = 186 / 2622;

/** A screen source this many times taller than wide counts as a portrait phone recording. */
export const PORTRAIT_MIN_RATIO = 1.9;

/** Where a fully-in zoom rect's centre sits on the canvas (starting value). */
export const ZOOM_FOCUS = { x: 540, y: 1135 } as const;

/** A fully-in zoom rect stays inside this canvas area (below the words band). */
export const ZOOM_VISIBLE = { left: 0, right: CANVAS.width, top: LAYOUT.phone.top, bottom: CANVAS.height } as const;

/** The one line shown and printed for any source this version cannot place in the phone. */
export const UNSUPPORTED_SOURCE_MESSAGE = "Only portrait phone recordings are supported in this version";

/** A caption delayed by the hook is dropped when it would show for less than this (seconds). */
export const MIN_DELAYED_CAPTION_SECONDS = 1;

type Source = Plan["sources"][string];
type Rect = CameraZoom["rect"];

// ---------------------------------------------------------------------------
// Source shape and status bar crop
// ---------------------------------------------------------------------------

/** The share of the source height to hide at the top: STATUS_BAR_CROP for a portrait screen recording, else 0. */
export function statusBarCrop(source: Pick<Source, "kind" | "width" | "height">): number {
  return source.kind === "screen" && source.height >= PORTRAIT_MIN_RATIO * source.width ? STATUS_BAR_CROP : 0;
}

/** True when the demo reel can show this source in the phone. */
export function isSupportedSource(source: Pick<Source, "kind" | "width" | "height">): boolean {
  return statusBarCrop(source) > 0;
}

/** The plan key of the first source a scene uses that cannot be shown, or null when all can. */
export function firstUnsupportedSource(plan: Pick<Plan, "sources" | "scenes">): string | null {
  for (const scene of plan.scenes) {
    const source = plan.sources[scene.source];
    if (source && !isSupportedSource(source)) return `sources.${scene.source}`;
  }
  return null;
}

/**
 * Maps a rect normalised to the full source into the picture left after cropping `crop` off the
 * top. The part of the rect inside the cropped band is clipped off.
 */
export function mapRectThroughCrop(rect: Rect, crop: number): Rect {
  const keep = 1 - crop;
  const clipped = Math.max(0, crop - rect.y);
  return { x: rect.x, y: (rect.y + clipped - crop) / keep, w: rect.w, h: Math.max(0, rect.h - clipped) / keep };
}

// ---------------------------------------------------------------------------
// Phone geometry
// ---------------------------------------------------------------------------

export interface SourceLayout {
  /** Share of the source height hidden at the top. */
  crop: number;
  /** Phone and screen in canvas px; the screen aspect uses the cropped height. */
  phone: PhoneGeometry;
  /** Height of the cropped picture in source px (what DeviceFrame is sized from). */
  croppedHeight: number;
  /** Where the whole, uncropped video sits inside the screen box (px, relative to the screen). */
  video: { top: number; width: number; height: number };
}

/** Phone and video placement for a source. Throws for a source the reel cannot show. */
export function sourceLayout(source: Pick<Source, "kind" | "width" | "height">): SourceLayout {
  if (!isSupportedSource(source)) throw new Error(UNSUPPORTED_SOURCE_MESSAGE);
  const crop = statusBarCrop(source);
  const croppedHeight = source.height * (1 - crop);
  const phone = phoneGeometry(source.width, croppedHeight);
  const width = phone.screen.width;
  const height = (width * source.height) / source.width;
  return { crop, phone, croppedHeight, video: { top: -crop * height, width, height } };
}

// ---------------------------------------------------------------------------
// Phone-layer camera
// ---------------------------------------------------------------------------
// The camera moves the whole phone layer. A camera state (scale s, centre c) means: the canvas
// point W(c) of the phone at rest is shown at ZOOM_FOCUS, magnified s times. W(c) is
//   ZOOM_FOCUS + ((cx - 0.5) * screen width, (cy - 0.5) * screen height),
// so the rest state (1, 0.5, 0.5) is the phone where it stands, untransformed.

/** A canvas point of the phone at rest: (u, v) normalised to the cropped screen. */
export function restPoint(layout: SourceLayout, u: number, v: number): { x: number; y: number } {
  const { screen } = layout.phone;
  return { x: screen.left + u * screen.width, y: screen.top + v * screen.height };
}

/** Largest scale that keeps a rect of this canvas size, centred on ZOOM_FOCUS, inside ZOOM_VISIBLE. */
function largestVisibleScale(widthPx: number, heightPx: number): number {
  const f = ZOOM_FOCUS;
  const v = ZOOM_VISIBLE;
  const limits = [
    widthPx > 0 ? (2 * Math.min(f.x - v.left, v.right - f.x)) / widthPx : Infinity,
    heightPx > 0 ? (2 * Math.min(f.y - v.top, v.bottom - f.y)) / heightPx : Infinity,
  ];
  return Math.min(...limits);
}

/** The camera state for a zoom whose rect is normalised to the cropped picture. */
export function phoneZoomTarget(zoom: CameraZoom, layout: SourceLayout): CameraState {
  const { screen } = layout.phone;
  const { x, y, w, h } = zoom.rect;
  const centre = restPoint(layout, x + w / 2, y + h / 2);
  const scale = Math.max(1, Math.min(zoom.scale, largestVisibleScale(w * screen.width, h * screen.height)));
  return Object.freeze({
    scale,
    cx: 0.5 + (centre.x - ZOOM_FOCUS.x) / screen.width,
    cy: 0.5 + (centre.y - ZOOM_FOCUS.y) / screen.height,
  });
}

export interface LayerTransform {
  /** For CSS `translate(translateX px, translateY px) scale(scale)` with transform-origin 0 0. */
  scale: number;
  translateX: number;
  translateY: number;
}

/** The phone layer's transform for a camera state, multiplied by the cut-settle scale (about ZOOM_FOCUS). */
export function phoneLayerTransform(state: CameraState, settle: number, layout: SourceLayout): LayerTransform {
  const { screen } = layout.phone;
  const wx = ZOOM_FOCUS.x + (state.cx - 0.5) * screen.width;
  const wy = ZOOM_FOCUS.y + (state.cy - 0.5) * screen.height;
  const scale = settle * state.scale;
  return { scale, translateX: ZOOM_FOCUS.x - scale * wx, translateY: ZOOM_FOCUS.y - scale * wy };
}

/** Where a canvas point of the phone at rest ends up under a layer transform. */
export function applyTransform(t: LayerTransform, p: { x: number; y: number }): { x: number; y: number } {
  return { x: t.translateX + t.scale * p.x, y: t.translateY + t.scale * p.y };
}

/** The scene's zooms with rects mapped into the cropped picture. */
export function mappedZooms(scene: Pick<Scene, "zooms">, crop: number): CameraZoom[] {
  return (scene.zooms ?? []).map((z) => ({ ...z, rect: mapRectThroughCrop(z.rect, crop) }));
}

/** The scene's camera timeline in the phone-layer model (scene-local output seconds). */
export function buildPhoneCamera(scene: Pick<Scene, "start" | "end" | "speed" | "zooms">, layout: SourceLayout): CameraTimeline {
  return buildSceneCamera(
    { start: scene.start, end: scene.end, speed: scene.speed, zooms: mappedZooms(scene, layout.crop) },
    undefined,
    { target: (zoom) => phoneZoomTarget(zoom, layout), clampToFrame: false },
  );
}

/** Scale of the phone layer at a scene-local frame: settles after every cut except the first scene. */
export function cutSettleScale(sceneIndex: number, localFrame: number, fps: number): number {
  if (sceneIndex === 0) return 1;
  const from = MOTION_DISTANCES.cutSettleFromScale;
  return from + (1 - from) * progress(localFrame, 0, durationFrames("cutSettle", fps), "enter");
}

// ---------------------------------------------------------------------------
// Whole-video timeline
// ---------------------------------------------------------------------------

export interface FrameSpan {
  from: number;
  durationInFrames: number;
}

export interface SceneTiming extends FrameSpan {
  index: number;
  scene: Scene;
  /** Composition frames to skip in the source: scene.start in seconds times fps (time, not source frames). */
  trimBefore: number;
  playbackRate: number;
  camera: CameraTimeline;
  /** Global frames where a zoom in starts. */
  zoomInStartFrames: number[];
  /** Global frames where each zoom is fully in (first frame at or after zoom.at). */
  fullyInFrames: number[];
}

export interface CaptionTiming extends FrameSpan {
  sceneId: string;
  text: string;
  emphasis?: string;
}

export interface DemoReelTimeline {
  fps: number;
  totalFrames: number;
  hook: (FrameSpan & { wordStarts: number[] }) | null;
  scenes: SceneTiming[];
  captions: CaptionTiming[];
  endCard: (FrameSpan & { partStarts: number[] }) | null;
  /** Every frame where a word or card element starts entering, sorted. */
  entryFrames: number[];
  zoomInStartFrames: number[];
  captionStartFrames: number[];
}

/** Frame span from cumulative seconds, so rounding never drifts. */
export function frameSpan(startSeconds: number, lengthSeconds: number, fps: number): FrameSpan {
  const from = secondsToFrames(startSeconds, fps);
  return { from, durationInFrames: secondsToFrames(startSeconds + lengthSeconds, fps) - from };
}

/**
 * Caption spans in step mode. A caption shows for its scene's span. A caption whose scene starts
 * before the hook has gone (hook end plus captionIn) starts then instead, and is dropped if that
 * leaves under MIN_DELAYED_CAPTION_SECONDS. A caption never starts on a frame in `taken`.
 */
export function captionSpans(
  scenes: ReadonlyArray<{ id: string; caption?: Scene["caption"] } & FrameSpan>,
  hookEnd: number | null,
  taken: ReadonlySet<number>,
  fps: number,
): CaptionTiming[] {
  const clear = hookEnd === null ? 0 : hookEnd + durationFrames("captionIn", fps);
  const minDelayed = secondsToFrames(MIN_DELAYED_CAPTION_SECONDS, fps);
  const used = new Set(taken);
  const out: CaptionTiming[] = [];
  for (const scene of scenes) {
    if (!scene.caption) continue;
    const end = scene.from + scene.durationInFrames;
    const delayed = scene.from < clear;
    let from = Math.max(scene.from, clear);
    while (used.has(from)) from += 1;
    if (from >= end) continue;
    if (delayed && end - from < minDelayed) continue;
    used.add(from);
    out.push({
      sceneId: scene.id,
      from,
      durationInFrames: end - from,
      text: scene.caption.text,
      ...(scene.caption.emphasis !== undefined ? { emphasis: scene.caption.emphasis } : {}),
    });
  }
  return out;
}

/** Everything the template needs, in frames. Throws for a source the reel cannot show. */
export function demoReelTimeline(plan: Plan, fps: number): DemoReelTimeline {
  const spans = timelineSpans(plan);
  const totalFrames = secondsToFrames(finishedSeconds(plan), fps);

  const scenes: SceneTiming[] = plan.scenes.map((scene, index) => {
    const source = plan.sources[scene.source];
    if (!source) throw new Error(`scene ${scene.id} uses unknown source ${scene.source}`);
    const span = spans.scenes[index]!;
    const camera = buildPhoneCamera(scene, sourceLayout(source));
    const frames = frameSpan(span.startSeconds, span.durationSeconds, fps);
    // Scene-local frame f plays at local time f / fps, so global frames are from + local frames.
    const at = (localSeconds: number) => frames.from + secondsToFrames(localSeconds, fps);
    return {
      index,
      scene,
      ...frames,
      trimBefore: scene.start * fps,
      playbackRate: scene.speed,
      camera,
      zoomInStartFrames: zoomInStarts(camera).map(at),
      fullyInFrames: (scene.zooms ?? []).map((z) => frames.from + Math.ceil(((z.at - scene.start) / scene.speed) * fps - 1e-6)),
    };
  });

  let hook: DemoReelTimeline["hook"] = null;
  if (plan.hook) {
    const words = plan.hook.text.split(/\s+/).filter((w) => w.length > 0).length;
    const t = hookTimings(words, plan.hook.holdSeconds, fps);
    hook = { from: 0, durationInFrames: t.exitEnd, wordStarts: t.wordStarts };
  }

  let endCard: DemoReelTimeline["endCard"] = null;
  if (plan.endCard && spans.endCard) {
    const span = frameSpan(spans.endCard.startSeconds, spans.endCard.durationSeconds, fps);
    const t = endCardTimings(fps);
    const parts = showsCredit(plan) ? [t.icon, t.name, t.cta, t.credit] : [t.icon, t.name, t.cta];
    endCard = { ...span, partStarts: parts.map((p) => span.from + p.start) };
  }

  const taken = new Set<number>([...(hook?.wordStarts ?? []), ...(endCard?.partStarts ?? [])]);
  const captions =
    plan.captions.mode === "step"
      ? captionSpans(
          scenes.map((s) => ({ id: s.scene.id, caption: s.scene.caption, from: s.from, durationInFrames: s.durationInFrames })),
          hook ? hook.from + hook.durationInFrames : null,
          taken,
          fps,
        )
      : [];

  const captionStartFrames = captions.map((c) => c.from);
  const entryFrames = [...taken, ...captionStartFrames].sort((a, b) => a - b);
  return {
    fps,
    totalFrames,
    hook,
    scenes,
    captions,
    endCard,
    entryFrames,
    zoomInStartFrames: scenes.flatMap((s) => s.zoomInStartFrames),
    captionStartFrames,
  };
}

/** The end card's credit line follows plan.credit. */
export function showsCredit(plan: Pick<Plan, "credit">): boolean {
  return plan.credit;
}

/** Camera state of a scene at a scene-local frame. */
export function sceneCameraAt(scene: SceneTiming, localFrame: number, fps: number): CameraState {
  return cameraAt(scene.camera, localFrame / fps);
}

// ---------------------------------------------------------------------------
// Motion blur on the phone layer
// ---------------------------------------------------------------------------
// The camera is analytic, so blur is made by drawing the phone layer several times at camera
// states sampled across a shutter window that ends on the frame itself, and averaging the copies.
// Only zoom and pan frames blur (look sheet: "Motion blur is applied to the phone layer only, and
// only during zoom and pan frames"); the cut settle never adds blur of its own.

/**
 * Shutter settings for the phone layer. `shutterFrames` is in composition frames. On a blurred
 * frame the sample count grows with the move so neighbouring copies sit about `maxStepPx` apart,
 * within `minSamples` to `maxSamples`.
 */
export const MOTION_BLUR = { maxStepPx: 3, minSamples: 4, maxSamples: 24, shutterFrames: 0.5, minTravelPx: 1 } as const;

export interface PhoneLayerSample {
  transform: LayerTransform;
  opacity: number;
}

const SCREEN_CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;

/** Largest distance any corner of the phone screen moves between two layer transforms (canvas px). */
export function screenCornerTravel(a: LayerTransform, b: LayerTransform, layout: SourceLayout): number {
  let most = 0;
  for (const [u, v] of SCREEN_CORNERS) {
    const p = restPoint(layout, u, v);
    const pa = applyTransform(a, p);
    const pb = applyTransform(b, p);
    most = Math.max(most, Math.hypot(pb.x - pa.x, pb.y - pa.y));
  }
  return most;
}

/** Number of copies for a blurred frame whose screen corners travel `travelPx` across the shutter. */
export function blurSampleCount(travelPx: number): number {
  const { maxStepPx, minSamples, maxSamples } = MOTION_BLUR;
  return Math.min(maxSamples, Math.max(minSamples, Math.ceil(travelPx / maxStepPx) + 1));
}

/**
 * Scene-local times (seconds) of `count` shutter samples for a frame, spread evenly from
 * `localFrame - shutterFrames` to `localFrame`, both ends included. The window start is clamped
 * to 0; the last time is exactly `localFrame / fps`.
 */
export function shutterSampleTimes(localFrame: number, fps: number, count: number): number[] {
  const end = localFrame / fps;
  const start = Math.max(0, (localFrame - MOTION_BLUR.shutterFrames) / fps);
  if (count <= 1) return [end];
  return Array.from({ length: count }, (_, k) => (k === count - 1 ? end : start + ((end - start) * k) / (count - 1)));
}

/**
 * The phone-layer copies to draw at a scene-local frame, in draw order. Without blur: one copy,
 * the frame's own transform at opacity 1. With blur: n copies (blurSampleCount of the largest
 * screen-corner travel across the shutter) spread evenly over the window, earliest first; the last
 * is the frame's own transform. The i-th drawn copy (1-based) has opacity 1 / i, so under "over"
 * compositing every copy ends up with weight 1 / n. Every copy uses the cut-settle value of
 * `localFrame`.
 */
export function phoneLayerSamples(
  timing: Pick<SceneTiming, "index" | "camera">,
  localFrame: number,
  fps: number,
  layout: SourceLayout,
): PhoneLayerSample[] {
  const settle = cutSettleScale(timing.index, localFrame, fps);
  const end = localFrame / fps;
  const own = phoneLayerTransform(cameraAt(timing.camera, end), settle, layout);
  const start = shutterSampleTimes(localFrame, fps, 2)[0]!;
  const moving = isCameraMoving(timing.camera, end) || isCameraMoving(timing.camera, start);
  if (!moving) return [{ transform: own, opacity: 1 }];
  const first = phoneLayerTransform(cameraAt(timing.camera, start), settle, layout);
  const travel = screenCornerTravel(first, own, layout);
  if (travel < MOTION_BLUR.minTravelPx) return [{ transform: own, opacity: 1 }];

  const n = blurSampleCount(travel);
  const times = shutterSampleTimes(localFrame, fps, n);
  return times.map((t, k) => ({
    transform: k === n - 1 ? own : phoneLayerTransform(cameraAt(timing.camera, t), settle, layout),
    opacity: 1 / (k + 1),
  }));
}

/** How the template draws one phone-layer copy. */
export interface PhoneLayerCopy {
  /** React key; copy 0 keeps key 0 on every frame, so it is never remounted. */
  key: number;
  transform: LayerTransform;
  /** Opacity style, or null for no opacity style (the single copy of a frame without blur). */
  opacity: number | null;
  /** Only copy 0 draws the drop shadow, so the shadow is never stacked. */
  shadow: boolean;
  /** Only copy 0 may carry the source audio. */
  audio: boolean;
}

/** Per-copy drawing props for the samples phoneLayerSamples returns, in draw order. */
export function phoneLayerCopies(samples: readonly PhoneLayerSample[]): PhoneLayerCopy[] {
  const blurred = samples.length > 1;
  return samples.map((s, i) => ({
    key: i,
    transform: s.transform,
    opacity: blurred ? s.opacity : null,
    shadow: i === 0,
    audio: i === 0,
  }));
}

// ---------------------------------------------------------------------------
// Sound files
// ---------------------------------------------------------------------------

/** Cue sounds that ship in public/sounds/. */
export const BUNDLED_CUES = ["whoosh", "pop"] as const;

/** Static file name of a sound id. */
export const soundFileName = (id: string): string => `sounds/${id}.wav`;

/**
 * A resolver for SoundCues: cue ids always map to their committed file; any other id (a music
 * bed) maps to its file only when that file is among `staticFiles`.
 */
export function soundResolver(staticFiles: readonly string[], toUrl: (name: string) => string): (id: string) => string | null {
  const present = new Set(staticFiles);
  return (id) => {
    const name = soundFileName(id);
    if ((BUNDLED_CUES as readonly string[]).includes(id)) return toUrl(name);
    return present.has(name) ? toUrl(name) : null;
  };
}

/** The line the phone shows for a source that has no staged file. */
export const notStagedLine = (sourceId: string): string => `Source ${sourceId} is not staged: render with npm run reel`;
