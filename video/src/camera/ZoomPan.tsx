// Applies the scene camera to its children. Use inside a Remotion Sequence that lasts the scene,
// so useCurrentFrame() is scene-local. All motion comes from the frame: no CSS transitions.
import type { ReactNode } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { cameraAt, cameraTransform } from "./camera";
import type { CameraTimeline } from "./camera";

export interface ZoomPanProps {
  timeline: CameraTimeline;
  width: number;
  height: number;
  children: ReactNode;
}

export function ZoomPan({ timeline, width, height, children }: ZoomPanProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const { scale, translateX, translateY } = cameraTransform(cameraAt(timeline, t), width, height);

  return (
    <div style={{ width, height, overflow: "hidden", position: "relative" }}>
      <div
        style={{
          width,
          height,
          transformOrigin: "center",
          transform: `translate(${translateX}px, ${translateY}px) scale(${scale})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
