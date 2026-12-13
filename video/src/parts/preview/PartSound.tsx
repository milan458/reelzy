// Preview for the sound part: lists the cue frames so a still shows what will play.
import React from "react";
import { AbsoluteFill, getStaticFiles, staticFile, useVideoConfig } from "remotion";
import { z } from "zod";
import { DEFAULT_BRAND } from "../../defaults";
import { BrandSchema } from "../../schema";
import { themeFromBrand } from "../../theme";
import { Backdrop } from "../Backdrop";
import { useBrandFonts } from "../fonts";
import { SoundCues } from "../SoundCues";
import { soundCues } from "../sound";

export const soundSchema = z.object({
  brand: BrandSchema,
  zoomInStartFrames: z.array(z.number().int().min(0)),
  captionStartFrames: z.array(z.number().int().min(0)),
  sounds: z.boolean(),
  music: z.string().min(1).nullable(),
});

export const soundDefaults: z.infer<typeof soundSchema> = {
  brand: DEFAULT_BRAND,
  zoomInStartFrames: [20, 80],
  captionStartFrames: [0, 60, 110],
  sounds: true,
  music: "bed-01",
};

/** Frame count of the preview (30 fps): five seconds. */
export const SOUND_PREVIEW_FRAMES = 150;

/** The id's test file, or null when public/test-sounds/<id>.wav is not there. */
const resolveTestSound = (id: string): string | null => {
  const path = `test-sounds/${id}.wav`;
  return getStaticFiles().some((file) => file.name === path) ? staticFile(path) : null;
};

export const PartSound: React.FC<z.infer<typeof soundSchema>> = ({
  brand,
  zoomInStartFrames,
  captionStartFrames,
  sounds,
  music,
}) => {
  const theme = themeFromBrand(brand);
  const fonts = useBrandFonts(theme);
  const { fps, durationInFrames } = useVideoConfig();
  const result = soundCues({
    zoomInStartFrames,
    captionStartFrames,
    totalFrames: durationInFrames,
    fps,
    sounds,
    music,
  });
  const lines = [
    ...result.cues.map((cue) => `${cue.id} at frame ${cue.from}  gain ${cue.gain.toFixed(3)}`),
    result.music
      ? `music ${result.music.id}  gain ${result.music.gain.toFixed(3)}  fade ${result.music.fadeOutStart} to ${result.music.end}`
      : "music off",
  ];
  return (
    <AbsoluteFill>
      <Backdrop theme={theme} />
      <AbsoluteFill style={{ padding: "260px 90px", color: theme.colors.text, fontFamily: fonts.body, fontSize: 48, fontWeight: 600 }}>
        {lines.map((line) => (
          <div key={line} style={{ marginBottom: 28 }}>
            {line}
          </div>
        ))}
      </AbsoluteFill>
      <SoundCues cues={result.cues} music={result.music} resolve={resolveTestSound} />
    </AbsoluteFill>
  );
};
