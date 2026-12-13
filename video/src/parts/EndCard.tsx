import React from "react";
import { Img, useCurrentFrame, useVideoConfig } from "remotion";
import { MOTION_DISTANCES } from "../motion";
import { CANVAS, LAYOUT, TYPE, type Theme } from "../theme";
import { progress } from "./anim";
import { fitText, sizeRange } from "./fit";
import { resolvedWeight, useBrandFonts } from "./fonts";
import { makeMeasure } from "./measure";
import { ctaTextColor, endCardTimings } from "./timing";

/** Credit line shown on the end card when the plan sets `credit`. */
export const CREDIT_TEXT = "Edited with reelzy";

const ICON_SIZE = 220;
const ICON_RADIUS = 48;
const ICON_LETTER_SIZE = 120;
const GAP_AFTER_ICON = 40;
const GAP_AFTER_NAME = 36;
const CTA_PADDING = { y: 22, x: 44 };
const RISE_PX = 16;
const CREDIT_BOTTOM_OFFSET = 40;
export const END_NAME_SIZES = sizeRange(TYPE.endName.size, 52, 4);

export const EndCard: React.FC<{
  headline: string;
  cta: string;
  showCredit: boolean;
  iconSrc?: string;
  theme: Theme;
}> = ({ headline, cta, showCredit, iconSrc, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fonts = useBrandFonts(theme);
  const box = LAYOUT.safeBox;
  const displayWeight = resolvedWeight(theme.fonts.display, TYPE.endName.weight);
  const iconWeight = resolvedWeight(theme.fonts.display, 800);
  const ctaWeight = resolvedWeight(theme.fonts.body, TYPE.endCta.weight);
  const creditWeight = resolvedWeight(theme.fonts.body, TYPE.credit.weight);
  const t = endCardTimings(fps);
  const onAccent = ctaTextColor(theme.colors.accent, theme.colors.text, theme.colors.background);

  const nameSize = React.useMemo(() => {
    if (!fonts.ready) return TYPE.endName.size as number;
    return fitText({
      words: [headline],
      measure: makeMeasure(fonts.display, displayWeight),
      maxWidth: box.right - box.left,
      maxLines: 1,
      sizes: END_NAME_SIZES,
    }).fontSize;
  }, [fonts.ready, fonts.display, displayWeight, headline, box.left, box.right]);

  const iconP = progress(frame, t.icon.start, t.icon.length, "enter");
  const nameP = progress(frame, t.name.start, t.name.length, "enter");
  const ctaP = progress(frame, t.cta.start, t.cta.length, "enter");
  const creditP = progress(frame, t.credit.start, t.credit.length, "enter");
  const iconScale = MOTION_DISTANCES.endCardIconFromScale + (1 - MOTION_DISTANCES.endCardIconFromScale) * iconP;
  const rise = (p: number) => `translateY(${(1 - p) * RISE_PX}px)`;

  return (
    <>
      <div
        style={{
          position: "absolute",
          left: box.left,
          width: box.right - box.left,
          top: box.top,
          height: box.bottom - box.top,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: ICON_SIZE,
            height: ICON_SIZE,
            borderRadius: ICON_RADIUS,
            overflow: "hidden",
            opacity: iconP,
            transform: `scale(${iconScale})`,
            backgroundColor: iconSrc ? undefined : theme.colors.accent,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: fonts.display,
            fontSize: ICON_LETTER_SIZE,
            fontWeight: iconWeight,
            fontSynthesis: "none",
            color: onAccent,
            lineHeight: 1,
          }}
        >
          {iconSrc ? (
            <Img src={iconSrc} style={{ width: ICON_SIZE, height: ICON_SIZE, objectFit: "cover" }} />
          ) : (
            Array.from(headline)[0]?.toUpperCase()
          )}
        </div>
        <div
          style={{
            marginTop: GAP_AFTER_ICON,
            whiteSpace: "nowrap",
            fontFamily: fonts.display,
            fontSize: nameSize,
            fontWeight: displayWeight,
            fontSynthesis: "none",
            lineHeight: 1.1,
            color: theme.colors.text,
            opacity: nameP,
            transform: rise(nameP),
          }}
        >
          {headline}
        </div>
        <div
          style={{
            marginTop: GAP_AFTER_NAME,
            padding: `${CTA_PADDING.y}px ${CTA_PADDING.x}px`,
            borderRadius: 9999,
            backgroundColor: theme.colors.accent,
            color: onAccent,
            fontFamily: fonts.body,
            fontSize: TYPE.endCta.size,
            fontWeight: ctaWeight,
            fontSynthesis: "none",
            lineHeight: 1.1,
            whiteSpace: "nowrap",
            opacity: ctaP,
            transform: rise(ctaP),
          }}
        >
          {cta}
        </div>
      </div>
      {showCredit ? (
        <div
          style={{
            position: "absolute",
            left: box.left,
            width: box.right - box.left,
            bottom: CANVAS.height - (box.bottom - CREDIT_BOTTOM_OFFSET),
            textAlign: "center",
            fontFamily: fonts.body,
            fontSize: TYPE.credit.size,
            fontWeight: creditWeight,
            fontSynthesis: "none",
            lineHeight: 1,
            color: theme.colors.text,
            opacity: TYPE.credit.opacity * creditP,
            transform: rise(creditP),
          }}
        >
          {CREDIT_TEXT}
        </div>
      ) : null}
    </>
  );
};
