import React from "react";
import { AbsoluteFill } from "remotion";
import { LAYOUT, type Theme } from "../theme";

/** Where the accent tint sits and how far it reaches (starting values). */
export const BACKDROP_TINT = { x: 540, y: 1100, radius: 760 } as const;

const rgba = (hex: string, alpha: number): string =>
  `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${alpha})`;

export const Backdrop: React.FC<{ theme: Theme }> = ({ theme }) => {
  const { x, y, radius } = BACKDROP_TINT;
  const { accent, background } = theme.colors;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: background,
        backgroundImage: `radial-gradient(circle ${radius}px at ${x}px ${y}px, ${rgba(accent, LAYOUT.accentTintOpacity)} 0px, ${rgba(accent, 0)} ${radius}px)`,
      }}
    />
  );
};
