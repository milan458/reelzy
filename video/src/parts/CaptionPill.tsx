import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { MOTION_DISTANCES } from "../motion";
import { LAYOUT, TYPE, type Theme } from "../theme";
import { progress } from "./anim";
import { fitText, sizeRange } from "./fit";
import { resolvedWeight, useBrandFonts } from "./fonts";
import { makeMeasure } from "./measure";
import { captionTimings, splitEmphasis } from "./timing";

export const CAPTION_SIZES = sizeRange(54, 44, 2);

const rgba = (hex: string, alpha: number): string =>
  `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${alpha})`;

export const CaptionPill: React.FC<{
  text: string;
  emphasis?: string;
  durationInFrames: number;
  theme: Theme;
}> = ({ text, emphasis, durationInFrames, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fonts = useBrandFonts(theme);
  const band = LAYOUT.wordsBand;
  const pill = LAYOUT.captionPill;
  const weight = resolvedWeight(theme.fonts.body, TYPE.caption.weight);
  const words = React.useMemo(() => text.split(/\s+/).filter((w) => w.length > 0), [text]);
  const t = captionTimings(durationInFrames, fps);

  const fit = React.useMemo(() => {
    if (!fonts.ready) return { fontSize: CAPTION_SIZES[0]!, lines: [words] };
    return fitText({
      words,
      measure: makeMeasure(fonts.body, weight),
      maxWidth: band.right - band.left - 2 * pill.paddingX,
      maxLines: TYPE.caption.maxLines,
      sizes: CAPTION_SIZES,
    });
  }, [fonts.ready, fonts.body, weight, words, band.left, band.right, pill.paddingX]);

  const [before, emph] = splitEmphasis(text, emphasis);
  const emStart = emph ? before.length : -1;
  const emEnd = emph ? before.length + emph.length : -1;

  // Character offset of each word in `text`, to colour the emphasis range exactly.
  const offsets: number[] = [];
  let cursor = 0;
  for (const word of words) {
    const at = text.indexOf(word, cursor);
    offsets.push(at);
    cursor = at + word.length;
  }

  const inP = progress(frame, t.inStart, t.inEnd - t.inStart, "enter");
  const outP = progress(frame, t.outStart, t.outEnd - t.outStart, "exit");
  const opacity = inP * (1 - outP);

  let wordIndex = 0;
  const renderWord = (word: string, start: number): React.ReactNode => {
    const parts: React.ReactNode[] = [];
    let i = 0;
    while (i < word.length) {
      const inEm = start + i >= emStart && start + i < emEnd;
      let j = i;
      while (j < word.length && (start + j >= emStart && start + j < emEnd) === inEm) j += 1;
      parts.push(
        <span key={i} style={{ color: inEm ? theme.colors.accent : theme.colors.text }}>
          {word.slice(i, j)}
        </span>,
      );
      i = j;
    }
    return parts;
  };

  return (
    <div
      style={{
        position: "absolute",
        left: band.left,
        width: band.right - band.left,
        top: band.top,
        height: band.bottom - band.top,
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-start",
      }}
    >
      <div
        style={{
          padding: `${pill.paddingY}px ${pill.paddingX}px`,
          borderRadius: pill.radius,
          backgroundColor: rgba(theme.colors.surface, pill.opacity),
          opacity,
          transform: `translateY(${(1 - inP) * MOTION_DISTANCES.captionRisePx}px)`,
          fontFamily: fonts.body,
          fontSize: fit.fontSize,
          fontWeight: weight,
          fontSynthesis: "none",
          lineHeight: 1.15,
          color: theme.colors.text,
        }}
      >
        {fit.lines.map((line, li) => (
          <div key={li} style={{ whiteSpace: "nowrap" }}>
            {line.map((word, wi) => {
              const start = offsets[wordIndex] ?? 0;
              wordIndex += 1;
              return (
                <React.Fragment key={wi}>
                  {wi > 0 ? " " : null}
                  {renderWord(word, start)}
                </React.Fragment>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};
