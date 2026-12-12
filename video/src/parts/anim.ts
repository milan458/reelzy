// Frame-driven helpers shared by the parts. Every interpolation is clamped.
import { interpolate } from "remotion";
import { curve, type CurveName } from "../motion";

/** 0 to 1 over [start, start + length] on a named curve, clamped on both ends. */
export function progress(frame: number, start: number, length: number, name: CurveName): number {
  return interpolate(frame, [start, start + Math.max(1, length)], [0, 1], {
    easing: curve(name),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
}
