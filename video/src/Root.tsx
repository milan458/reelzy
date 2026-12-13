import React from "react";
import { Composition, Folder } from "remotion";
import { z } from "zod";
import { DEFAULT_BRAND, DEFAULT_PLANS } from "./defaults";
import { DemoReel } from "./formats/DemoReel";
import { Placeholder } from "./formats/Placeholder";
import { REFERENCE_FPS, secondsToFrames } from "./motion";
import {
  PREVIEW_FRAMES,
  PartCaption,
  PartEndCard,
  PartHook,
  PartPhone,
  captionDefaults,
  captionSchema,
  endCardDefaults,
  endCardSchema,
  hookDefaults,
  hookSchema,
  phoneDefaults,
  phoneSchema,
} from "./parts/preview/Previews";
import { PartSound, SOUND_PREVIEW_FRAMES, soundDefaults, soundSchema } from "./parts/preview/PartSound";
import { CANVAS } from "./theme";
import { BrandSchema, FORMAT_IDS, MediaSchema, PlanSchema, finishedSeconds, formatMismatch, outputSize } from "./schema";

// media: staged file names under public/, set by `npm run reel`.
const PropsSchema = z.object({ plan: PlanSchema, brand: BrandSchema, media: MediaSchema.optional() });
type Props = z.infer<typeof PropsSchema>;

/** The look sheet is written at this rate. */
const PREVIEW_FPS = REFERENCE_FPS;

export const RemotionRoot: React.FC = () => (
  <>
    {FORMAT_IDS.map((id) => {
      // Each composition starts with a plan that is valid for its own format.
      const defaultProps: Props = { plan: DEFAULT_PLANS[id], brand: DEFAULT_BRAND };
      const size = outputSize(defaultProps.plan);
      const fps = defaultProps.plan.output.fps;
      return (
        <Composition<typeof PropsSchema, Props>
          key={id}
          id={id}
          component={id === "demo-reel" ? DemoReel : Placeholder}
          schema={PropsSchema}
          defaultProps={defaultProps}
          width={size.width}
          height={size.height}
          fps={fps}
          durationInFrames={secondsToFrames(finishedSeconds(defaultProps.plan), fps)}
          calculateMetadata={({ props }) => {
            // Validate whatever props arrive (Studio edits, --props files) before sizing.
            const { plan } = PropsSchema.parse(props);
            const mismatch = formatMismatch(plan, id);
            if (mismatch) throw new Error(mismatch);
            const { width, height } = outputSize(plan);
            return {
              width,
              height,
              fps: plan.output.fps,
              durationInFrames: secondsToFrames(finishedSeconds(plan), plan.output.fps),
            };
          }}
        />
      );
    })}
    <Folder name="parts">
      <Composition
        id="part-phone"
        component={PartPhone}
        schema={phoneSchema}
        defaultProps={phoneDefaults}
        width={CANVAS.width}
        height={CANVAS.height}
        fps={PREVIEW_FPS}
        durationInFrames={PREVIEW_FRAMES.phone}
      />
      <Composition
        id="part-hook"
        component={PartHook}
        schema={hookSchema}
        defaultProps={hookDefaults}
        width={CANVAS.width}
        height={CANVAS.height}
        fps={PREVIEW_FPS}
        durationInFrames={PREVIEW_FRAMES.hook}
      />
      <Composition
        id="part-caption"
        component={PartCaption}
        schema={captionSchema}
        defaultProps={captionDefaults}
        width={CANVAS.width}
        height={CANVAS.height}
        fps={PREVIEW_FPS}
        durationInFrames={PREVIEW_FRAMES.caption}
      />
      <Composition
        id="part-endcard"
        component={PartEndCard}
        schema={endCardSchema}
        defaultProps={endCardDefaults}
        width={CANVAS.width}
        height={CANVAS.height}
        fps={PREVIEW_FPS}
        durationInFrames={PREVIEW_FRAMES.endcard}
      />
      <Composition
        id="part-sound"
        component={PartSound}
        schema={soundSchema}
        defaultProps={soundDefaults}
        width={CANVAS.width}
        height={CANVAS.height}
        fps={PREVIEW_FPS}
        durationInFrames={SOUND_PREVIEW_FRAMES}
      />
    </Folder>
  </>
);
