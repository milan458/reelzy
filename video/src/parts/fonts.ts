// Loads the brand's fonts through @remotion/google-fonts: latin subset, normal
// style, and only the weights the parts use.
import React from "react";
import { cancelRender, continueRender, delayRender } from "remotion";
import { getInfo as infoBebasNeue, loadFont as loadBebasNeue } from "@remotion/google-fonts/BebasNeue";
import { getInfo as infoDMSans, loadFont as loadDMSans } from "@remotion/google-fonts/DMSans";
import { getInfo as infoInstrumentSerif, loadFont as loadInstrumentSerif } from "@remotion/google-fonts/InstrumentSerif";
import { getInfo as infoInter, loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { getInfo as infoInterTight, loadFont as loadInterTight } from "@remotion/google-fonts/InterTight";
import { getInfo as infoManrope, loadFont as loadManrope } from "@remotion/google-fonts/Manrope";
import { getInfo as infoSora, loadFont as loadSora } from "@remotion/google-fonts/Sora";
import { getInfo as infoSpaceGrotesk, loadFont as loadSpaceGrotesk } from "@remotion/google-fonts/SpaceGrotesk";
import type { FontName } from "../schema";
import type { Theme } from "../theme";

/** Weights the parts use: caption/CTA/hook-name (500 credit, 600, 800). */
export const PART_WEIGHTS = [500, 600, 800] as const;

/** The weight in `available` nearest to each requested weight; ties pick the heavier. */
export function pickWeights(requested: number[], available: number[]): number[] {
  if (available.length === 0) return [];
  const picked = new Set<number>();
  for (const want of requested) {
    let best = available[0]!;
    for (const weight of available) {
      const d = Math.abs(weight - want);
      const bestD = Math.abs(best - want);
      if (d < bestD || (d === bestD && weight > best)) best = weight;
    }
    picked.add(best);
  }
  return [...picked].sort((a, b) => a - b);
}

/** The loaded weight of `font` nearest to `wanted`; ties pick the heavier. */
export function resolvedWeight(font: FontName, wanted: number): number {
  return pickWeights([wanted], FONT_LOADERS[font].available)[0] ?? wanted;
}

interface Loaded {
  fontFamily: string;
  waitUntilDone: () => Promise<undefined>;
}

interface FontEntry {
  /** Weights this font offers in the normal style with a latin subset. */
  available: number[];
  load: (weights: number[]) => Loaded;
}

type LooseLoader = (
  style: "normal",
  options: { weights: string[]; subsets: string[]; ignoreTooManyRequestsWarning?: boolean },
) => Loaded;

function entry(getInfo: () => { fonts: { normal: Record<string, unknown> } }, loadFont: unknown): FontEntry {
  const loader = loadFont as LooseLoader;
  return {
    available: Object.keys(getInfo().fonts.normal).map(Number),
    load: (weights) =>
      loader("normal", { weights: weights.map(String), subsets: ["latin"], ignoreTooManyRequestsWarning: true }),
  };
}

/** One static import per FONT_LIST name. A missing name fails typecheck. */
export const FONT_LOADERS: Record<FontName, FontEntry> = {
  Inter: entry(infoInter, loadInter),
  "Inter Tight": entry(infoInterTight, loadInterTight),
  Manrope: entry(infoManrope, loadManrope),
  "DM Sans": entry(infoDMSans, loadDMSans),
  "Space Grotesk": entry(infoSpaceGrotesk, loadSpaceGrotesk),
  Sora: entry(infoSora, loadSora),
  "Bebas Neue": entry(infoBebasNeue, loadBebasNeue),
  "Instrument Serif": entry(infoInstrumentSerif, loadInstrumentSerif),
};

const pending = new Map<FontName, Promise<void>>();

/** Starts loading a font (once) and resolves when it is ready. */
export function loadBrandFont(name: FontName): Promise<void> {
  const cached = pending.get(name);
  if (cached) return cached;
  const font = FONT_LOADERS[name];
  const loaded = font.load(pickWeights([...PART_WEIGHTS], font.available));
  const promise = loaded.waitUntilDone().then(() => undefined);
  pending.set(name, promise);
  return promise;
}

export interface BrandFonts {
  /** CSS font-family strings. */
  display: string;
  body: string;
  /** True once both families are loaded; measure text only when ready. */
  ready: boolean;
}

const cssFamily = (name: FontName): string => `"${name}", sans-serif`;

/** Loads both families, holds the render until they are ready, returns CSS families. */
export function useBrandFonts(theme: Pick<Theme, "fonts">): BrandFonts {
  const { display, body } = theme.fonts;
  const [ready, setReady] = React.useState(false);
  const [handle] = React.useState(() => delayRender(`Loading fonts ${display} and ${body}`));
  React.useEffect(() => {
    let live = true;
    Promise.all([loadBrandFont(display), loadBrandFont(body)])
      .then(() => {
        if (!live) return;
        setReady(true);
        continueRender(handle);
      })
      .catch((err: unknown) => cancelRender(err));
    return () => {
      live = false;
    };
  }, [display, body, handle]);
  return { display: cssFamily(display), body: cssFamily(body), ready };
}
