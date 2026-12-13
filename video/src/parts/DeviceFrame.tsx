import React from "react";
import { CANVAS, LAYOUT } from "../theme";

export interface PhoneGeometry {
  outer: { left: number; top: number; width: number; height: number };
  screen: { left: number; top: number; width: number; height: number };
}

/** Phone and screen rectangles in canvas px. Screen height follows the source aspect. */
export function phoneGeometry(sourceWidth: number, sourceHeight: number): PhoneGeometry {
  const { width, top, bezel } = LAYOUT.phone;
  const left = (CANVAS.width - width) / 2;
  const screenWidth = width - 2 * bezel;
  const screenHeight = (screenWidth * sourceHeight) / sourceWidth;
  return {
    outer: { left, top, width, height: screenHeight + 2 * bezel },
    screen: { left: left + bezel, top: top + bezel, width: screenWidth, height: screenHeight },
  };
}

/**
 * A generic phone: plain rounded body, bezel and screen. No notch, island or buttons.
 * `shadow` (default true) draws the drop shadow; false leaves it off.
 */
export const DeviceFrame: React.FC<{
  sourceWidth: number;
  sourceHeight: number;
  shadow?: boolean;
  children?: React.ReactNode;
}> = ({ sourceWidth, sourceHeight, shadow: withShadow = true, children }) => {
  const { outer, screen } = phoneGeometry(sourceWidth, sourceHeight);
  const { body, outerRadius, screenRadius, shadow, bezel } = LAYOUT.phone;
  return (
    <div
      style={{
        position: "absolute",
        left: outer.left,
        top: outer.top,
        width: outer.width,
        height: outer.height,
        borderRadius: outerRadius,
        backgroundColor: body,
        ...(withShadow ? { boxShadow: shadow } : {}),
      }}
    >
      <div
        style={{
          position: "absolute",
          left: bezel,
          top: bezel,
          width: screen.width,
          height: screen.height,
          borderRadius: screenRadius,
          overflow: "hidden",
        }}
      >
        {children}
      </div>
    </div>
  );
};
