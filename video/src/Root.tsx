import React from "react";
import { Composition } from "remotion";
import { z } from "zod";
import { DEFAULT_BRAND, DEFAULT_PLANS } from "./defaults";
import { Placeholder } from "./formats/Placeholder";
import { secondsToFrames } from "./motion";
import { BrandSchema, FORMAT_IDS, PlanSchema, finishedSeconds, formatMismatch, outputSize } from "./schema";

const PropsSchema = z.object({ plan: PlanSchema, brand: BrandSchema });
type Props = z.infer<typeof PropsSchema>;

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
          component={Placeholder}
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
  </>
);
