// Preview compositions for the parts. Judge the look on stills before a template exists.
import React from "react";
import { AbsoluteFill } from "remotion";
import { z } from "zod";
import { DEFAULT_BRAND, DEFAULT_PLANS } from "../../defaults";
import { BrandSchema } from "../../schema";
import { themeFromBrand } from "../../theme";
import { Backdrop } from "../Backdrop";
import { CaptionPill } from "../CaptionPill";
import { DeviceFrame } from "../DeviceFrame";
import { EndCard } from "../EndCard";
import { HookTitle } from "../HookTitle";
import { SampleScreen } from "./SampleScreen";

/** Source size of the sample recording (a 6.1 inch portrait screen). */
export const SAMPLE_SOURCE = { width: 1206, height: 2622 } as const;

const demo = DEFAULT_PLANS["demo-reel"];
const sampleCaption = demo.scenes[1]?.caption ?? { text: "Pick one and type its name", emphasis: "one" };
const sampleEndCard = demo.endCard ?? { headline: "Sample app", cta: "Try it free" };

export const phoneSchema = z.object({ brand: BrandSchema });
export const hookSchema = z.object({
  brand: BrandSchema,
  text: z.string().min(1),
  holdSeconds: z.number().min(1.2).max(3),
});
export const captionSchema = z.object({
  brand: BrandSchema,
  text: z.string().min(1),
  emphasis: z.string().optional(),
});
export const endCardSchema = z.object({
  brand: BrandSchema,
  headline: z.string().min(1),
  cta: z.string().min(1),
  showCredit: z.boolean(),
});

export const phoneDefaults: z.infer<typeof phoneSchema> = { brand: DEFAULT_BRAND };
export const hookDefaults: z.infer<typeof hookSchema> = {
  brand: DEFAULT_BRAND,
  text: demo.hook?.text ?? "Nine looks, one command each",
  holdSeconds: demo.hook?.holdSeconds ?? 2,
};
export const captionDefaults: z.infer<typeof captionSchema> = {
  brand: DEFAULT_BRAND,
  text: sampleCaption.text,
  emphasis: sampleCaption.emphasis,
};
export const endCardDefaults: z.infer<typeof endCardSchema> = {
  brand: DEFAULT_BRAND,
  headline: sampleEndCard.headline,
  cta: sampleEndCard.cta,
  showCredit: true,
};

/** Frame counts of the previews (30 fps). */
export const PREVIEW_FRAMES = { phone: 30, hook: 60, caption: 90, endcard: 75 } as const;

const Phone: React.FC = () => (
  <DeviceFrame sourceWidth={SAMPLE_SOURCE.width} sourceHeight={SAMPLE_SOURCE.height}>
    <SampleScreen />
  </DeviceFrame>
);

export const PartPhone: React.FC<z.infer<typeof phoneSchema>> = ({ brand }) => (
  <AbsoluteFill>
    <Backdrop theme={themeFromBrand(brand)} />
    <Phone />
  </AbsoluteFill>
);

export const PartHook: React.FC<z.infer<typeof hookSchema>> = ({ brand, text, holdSeconds }) => {
  const theme = themeFromBrand(brand);
  return (
    <AbsoluteFill>
      <Backdrop theme={theme} />
      <Phone />
      <HookTitle text={text} holdSeconds={holdSeconds} theme={theme} />
    </AbsoluteFill>
  );
};

export const PartCaption: React.FC<z.infer<typeof captionSchema>> = ({ brand, text, emphasis }) => {
  const theme = themeFromBrand(brand);
  return (
    <AbsoluteFill>
      <Backdrop theme={theme} />
      <Phone />
      <CaptionPill text={text} emphasis={emphasis} durationInFrames={PREVIEW_FRAMES.caption} theme={theme} />
    </AbsoluteFill>
  );
};

export const PartEndCard: React.FC<z.infer<typeof endCardSchema>> = ({ brand, headline, cta, showCredit }) => {
  const theme = themeFromBrand(brand);
  return (
    <AbsoluteFill>
      <Backdrop theme={theme} />
      <EndCard headline={headline} cta={cta} showCredit={showCredit} theme={theme} />
    </AbsoluteFill>
  );
};
