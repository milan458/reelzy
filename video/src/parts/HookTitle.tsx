import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { MOTION_DISTANCES } from "../motion";
import { LAYOUT, TYPE, type Theme } from "../theme";
import { progress } from "./anim";
import { fitText, sizeRange } from "./fit";
import { resolvedWeight, useBrandFonts } from "./fonts";
import { makeMeasure } from "./measure";
import { hookTimings } from "./timing";

export const HOOK_SIZES = sizeRange(92, 72, 4);

export const HookTitle: React.FC<{ text: string; holdSeconds: number; theme: Theme }> = ({
  text,
  holdSeconds,
  theme,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fonts = useBrandFonts(theme);
  const band = LAYOUT.wordsBand;
  const weight = resolvedWeight(theme.fonts.display, TYPE.hook.weight);
  const words = React.useMemo(() => text.split(/\s+/).filter((w) => w.length > 0), [text]);
  const t = hookTimings(words.length, holdSeconds, fps);

  const fit = React.useMemo(() => {
    if (!fonts.ready) return { fontSize: HOOK_SIZES[0]!, lines: [words] };
    return fitText({
      words,
      measure: makeMeasure(fonts.display, weight, TYPE.hook.tracking),
      maxWidth: band.right - band.left,
      maxLines: TYPE.hook.maxLines,
      sizes: HOOK_SIZES,
    });
  }, [fonts.ready, fonts.display, weight, words, band.left, band.right]);

  if (frame >= t.exitEnd) return null;

  const out = progress(frame, t.exitStart, t.exitEnd - t.exitStart, "exit");
  let index = 0;
  return (
    <div
      style={{
        position: "absolute",
        left: band.left,
        width: band.right - band.left,
        top: band.top,
        height: band.bottom - band.top,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        opacity: 1 - out,
        transform: `translateY(${-out * MOTION_DISTANCES.hookOutRisePx}px)`,
      }}
    >
      {fit.lines.map((line, li) => (
        <div
          key={li}
          style={{
            whiteSpace: "nowrap",
            fontFamily: fonts.display,
            fontSize: fit.fontSize,
            fontWeight: weight,
            fontSynthesis: "none",
            lineHeight: TYPE.hook.lineHeight,
            letterSpacing: TYPE.hook.tracking,
            color: theme.colors.text,
          }}
        >
          {line.map((word, wi) => {
            const p = progress(frame, t.wordStarts[index] ?? 0, t.wordInFrames, "enter");
            index += 1;
            return (
              <React.Fragment key={wi}>
                {wi > 0 ? " " : null}
                <span
                  style={{
                    display: "inline-block",
                    opacity: p,
                    transform: `translateY(${(1 - p) * MOTION_DISTANCES.hookWordRisePx}px)`,
                  }}
                >
                  {word}
                </span>
              </React.Fragment>
            );
          })}
        </div>
      ))}
    </div>
  );
};
