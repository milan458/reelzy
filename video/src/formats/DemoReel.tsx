// The Screen demo reel template (docs/look-sheet-demo-reel.md). All timing and geometry
// comes from demo-reel-timeline.ts; this file only reads it and places the parts.
import React from "react";
import { AbsoluteFill, OffthreadVideo, Sequence, getStaticFiles, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop } from "../parts/Backdrop";
import { CaptionPill } from "../parts/CaptionPill";
import { DeviceFrame } from "../parts/DeviceFrame";
import { EndCard } from "../parts/EndCard";
import { HookTitle } from "../parts/HookTitle";
import { SoundCues } from "../parts/SoundCues";
import { soundCues } from "../parts/sound";
import type { Brand, Media, Plan } from "../schema";
import { themeFromBrand } from "../theme";
import {
  demoReelTimeline,
  notStagedLine,
  phoneLayerCopies,
  phoneLayerSamples,
  showsCredit,
  soundResolver,
  sourceLayout,
} from "./demo-reel-timeline";
import type { SceneTiming } from "./demo-reel-timeline";

export interface DemoReelProps {
  plan: Plan;
  brand: Brand;
  /** File names under public/, as staged by `npm run reel`. */
  media?: Media;
}

type Source = Plan["sources"][string];

const NotStaged: React.FC<{ sourceId: string }> = ({ sourceId }) => (
  <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: 40 }}>
    <div style={{ color: "#FFFFFF", fontFamily: "sans-serif", fontSize: 30, lineHeight: 1.3, textAlign: "center" }}>
      {notStagedLine(sourceId)}
    </div>
  </AbsoluteFill>
);

/**
 * One scene: the phone with its recording, moved as one layer by the camera and the cut settle.
 * During zoom and pan frames the layer is drawn once per motion-blur sample, earliest first, the
 * i-th copy at opacity 1/i ("over" compositing then weights every copy equally). Only the first
 * copy draws the drop shadow and may carry the source audio; it keeps the same key and parent on
 * every frame, so it is never remounted. Without blur the layer is drawn once, with no opacity.
 * Every copy plays the same source time.
 */
const ScenePhone: React.FC<{ timing: SceneTiming; source: Source; src: string | null; keepAudio: boolean }> = ({
  timing,
  source,
  src,
  keepAudio,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const layout = sourceLayout(source);
  const copies = phoneLayerCopies(phoneLayerSamples(timing, frame, fps, layout));
  return (
    <>
      {copies.map(({ key, transform: t, opacity, shadow, audio }) => (
        <AbsoluteFill
          key={key}
          style={{
            transformOrigin: "0 0",
            transform: `translate(${t.translateX}px, ${t.translateY}px) scale(${t.scale})`,
            ...(opacity === null ? {} : { opacity }),
          }}
        >
          <DeviceFrame sourceWidth={source.width} sourceHeight={layout.croppedHeight} shadow={shadow}>
            {src ? (
              <OffthreadVideo
                src={src}
                trimBefore={timing.trimBefore}
                playbackRate={timing.playbackRate}
                muted={!audio || !keepAudio}
                style={{
                  position: "absolute",
                  left: 0,
                  top: layout.video.top,
                  width: layout.video.width,
                  height: layout.video.height,
                }}
              />
            ) : (
              <NotStaged sourceId={timing.scene.source} />
            )}
          </DeviceFrame>
        </AbsoluteFill>
      ))}
    </>
  );
};

export const DemoReel: React.FC<DemoReelProps> = ({ plan, brand, media }) => {
  const { fps } = useVideoConfig();
  const theme = themeFromBrand(brand);
  const timeline = React.useMemo(() => demoReelTimeline(plan, fps), [plan, fps]);
  const resolve = React.useMemo(() => soundResolver(getStaticFiles().map((f) => f.name), staticFile), []);
  const sound = soundCues({
    zoomInStartFrames: timeline.zoomInStartFrames,
    captionStartFrames: timeline.captionStartFrames,
    totalFrames: timeline.totalFrames,
    fps,
    sounds: plan.audio.sounds,
    music: plan.audio.music,
  });
  const iconName = media?.icon;

  return (
    <AbsoluteFill>
      <Backdrop theme={theme} />
      {timeline.scenes.map((timing) => {
        const name = media?.sources[timing.scene.source];
        return (
          <Sequence key={timing.scene.id} from={timing.from} durationInFrames={timing.durationInFrames}>
            <ScenePhone
              timing={timing}
              source={plan.sources[timing.scene.source]!}
              src={name ? staticFile(name) : null}
              keepAudio={plan.audio.keepSourceAudio}
            />
          </Sequence>
        );
      })}
      {plan.hook && timeline.hook ? (
        <Sequence from={timeline.hook.from} durationInFrames={timeline.hook.durationInFrames}>
          <HookTitle text={plan.hook.text} holdSeconds={plan.hook.holdSeconds} theme={theme} />
        </Sequence>
      ) : null}
      {timeline.captions.map((caption) => (
        <Sequence key={caption.sceneId} from={caption.from} durationInFrames={caption.durationInFrames}>
          <CaptionPill
            text={caption.text}
            emphasis={caption.emphasis}
            durationInFrames={caption.durationInFrames}
            theme={theme}
          />
        </Sequence>
      ))}
      {plan.endCard && timeline.endCard ? (
        <Sequence from={timeline.endCard.from} durationInFrames={timeline.endCard.durationInFrames}>
          <Backdrop theme={theme} />
          <EndCard
            headline={plan.endCard.headline}
            cta={plan.endCard.cta}
            showCredit={showsCredit(plan)}
            iconSrc={iconName ? staticFile(iconName) : undefined}
            theme={theme}
          />
        </Sequence>
      ) : null}
      <SoundCues cues={sound.cues} music={sound.music} resolve={resolve} />
    </AbsoluteFill>
  );
};
