// Preview only: plain grey blocks standing in for a screen recording.
// Templates never use this.
import React from "react";

const ROWS = 9;

export const SampleScreen: React.FC = () => (
  <div style={{ position: "absolute", inset: 0, backgroundColor: "#F2F2F4", padding: 28, boxSizing: "border-box" }}>
    <div style={{ height: 96, borderRadius: 20, backgroundColor: "#C9CBD1" }} />
    <div style={{ marginTop: 28, display: "flex", flexDirection: "column", gap: 20 }}>
      {Array.from({ length: ROWS }, (_, i) => (
        <div key={i} style={{ height: 120, borderRadius: 20, backgroundColor: "#DEDFE3" }} />
      ))}
    </div>
  </div>
);
