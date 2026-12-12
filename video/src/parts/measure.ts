// Text measuring for fitText, backed by @remotion/layout-utils.
import { measureText } from "@remotion/layout-utils";

/** A measure(text, fontSize) function for one family, weight and letter spacing. */
export function makeMeasure(fontFamily: string, fontWeight: number, letterSpacing?: string) {
  return (text: string, fontSize: number): number =>
    measureText({ text, fontFamily, fontSize, fontWeight, letterSpacing }).width;
}
