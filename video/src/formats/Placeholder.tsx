// Wiring test only. Not the design: no phone, zooms, captions or motion.
import React from "react";
import { AbsoluteFill, Sequence, useVideoConfig } from "remotion";
import type { Brand, Plan } from "../schema";
import { timelineSpans } from "../schema";
import { secondsToFrames } from "../motion";
import { themeFromBrand } from "../theme";

export interface FormatProps {
  plan: Plan;
  brand: Brand;
}

const Label: React.FC<{ lines: string[]; color: string; font: string }> = ({ lines, color, font }) => (
  <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", padding: 80 }}>
    {lines.map((line, i) => (
      <div key={i} style={{ color, fontFamily: font, fontSize: i === 0 ? 72 : 48, margin: 12 }}>
        {line}
      </div>
    ))}
  </AbsoluteFill>
);

export const Placeholder: React.FC<FormatProps> = ({ plan, brand }) => {
  const { fps } = useVideoConfig();
  const theme = themeFromBrand(brand);
  const spans = timelineSpans(plan);
  // Frame boundaries come from cumulative seconds, so rounding never drifts.
  const frameSpan = (start: number, length: number) => {
    const from = secondsToFrames(start, fps);
    return { from, durationInFrames: secondsToFrames(start + length, fps) - from };
  };

  return (
    <AbsoluteFill style={{ backgroundColor: theme.colors.background }}>
      {plan.scenes.map((scene, i) => {
        const span = spans.scenes[i]!;
        const { from, durationInFrames } = frameSpan(span.startSeconds, span.durationSeconds);
        const lines = [scene.id, scene.beat];
        if (scene.caption) lines.push(scene.caption.text);
        return (
          <Sequence key={scene.id} from={from} durationInFrames={durationInFrames}>
            <Label lines={lines} color={theme.colors.text} font={theme.fonts.body} />
          </Sequence>
        );
      })}
      {plan.endCard && spans.endCard ? (
        <Sequence {...frameSpan(spans.endCard.startSeconds, spans.endCard.durationSeconds)}>
          <Label lines={[plan.endCard.headline]} color={theme.colors.text} font={theme.fonts.display} />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};
