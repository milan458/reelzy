// Turns a brand file into the tokens a template reads, and holds the layout
// constants from docs/look-sheet-demo-reel.md.
import type { Brand, FontName } from "./schema";

export const CANVAS = { width: 1080, height: 1920 } as const;

export const LAYOUT = {
  /** Everything with words stays inside this box. */
  safeBox: { left: 60, right: 960, top: 220, bottom: 1500 },
  /** Holds the hook, then the step captions. */
  wordsBand: { left: 72, right: 948, top: 240, bottom: 430 },
  phone: {
    top: 470,
    width: 590,
    bezel: 12,
    outerRadius: 72,
    screenRadius: 60,
    body: "#0E0E10",
    shadow: "0 40px 120px rgba(0, 0, 0, 0.45)",
  },
  /** Soft radial tint of the accent behind the phone. */
  accentTintOpacity: 0.14,
  captionPill: { opacity: 0.92, radius: 28, paddingY: 18, paddingX: 28 },
} as const;

export const TYPE = {
  hook: { role: "display", size: 92, weight: 800, maxLines: 2, lineHeight: 1.02, tracking: "-0.02em" },
  caption: { role: "body", size: 54, weight: 600, maxLines: 2 },
  endName: { role: "display", size: 76, weight: 800, maxLines: 1 },
  endCta: { role: "body", size: 40, weight: 600, maxLines: 1 },
  credit: { role: "body", size: 28, weight: 500, opacity: 0.6 },
} as const;

/** Share of the text colour mixed into the background when no surface is given. */
const SURFACE_MIX = 0.1;

const toRgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

const toHex = (rgb: number[]): string =>
  "#" + rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("").toUpperCase();

/** Mix `amount` (0 to 1) of colour `b` into colour `a`. */
export function mixHex(a: string, b: string, amount: number): string {
  const ra = toRgb(a);
  const rb = toRgb(b);
  return toHex(ra.map((c, i) => c + (rb[i]! - c) * amount));
}

export interface Theme {
  colors: { background: string; text: string; accent: string; surface: string };
  fonts: { display: FontName; body: FontName };
  layout: typeof LAYOUT;
  type: typeof TYPE;
  canvas: typeof CANVAS;
}

export function themeFromBrand(brand: Brand): Theme {
  const { background, text, accent, surface } = brand.colors;
  return {
    colors: {
      background,
      text,
      accent,
      // Derived from the background when the brand gives none.
      surface: surface ?? mixHex(background, text, SURFACE_MIX),
    },
    fonts: { display: brand.fonts.display, body: brand.fonts.body },
    layout: LAYOUT,
    type: TYPE,
    canvas: CANVAS,
  };
}
