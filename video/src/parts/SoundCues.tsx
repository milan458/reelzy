import React from "react";
import { Audio, Sequence } from "remotion";
import { musicVolumeAt, type Cue, type MusicBed } from "./sound";

/**
 * Places the sounds. Frames are relative to where this component starts, so wrap
 * it in a Sequence if the sounds should be offset. An id that resolves to null is skipped.
 */
export const SoundCues: React.FC<{
  cues: Cue[];
  music: MusicBed | null;
  resolve: (id: string) => string | null;
}> = ({ cues, music, resolve }) => {
  const bedSrc = music ? resolve(music.id) : null;
  return (
    <>
      {bedSrc && music ? (
        // "extend" keeps the frame counting across loops, so the fade stays at the end.
        <Audio
          src={bedSrc}
          loop
          loopVolumeCurveBehavior="extend"
          volume={(frame) => musicVolumeAt(frame, music)}
        />
      ) : null}
      {cues.map((cue) => {
        const src = resolve(cue.id);
        if (!src) return null;
        return (
          <Sequence key={`${cue.id}@${cue.from}`} from={cue.from} layout="none">
            <Audio src={src} volume={cue.gain} />
          </Sequence>
        );
      })}
    </>
  );
};
