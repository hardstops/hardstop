"use client";

import React from "react";

interface ArchitecturalGridProps {
  tone?: "concrete" | "bunker";
  pulseRed?: boolean;
  className?: string;
}

/**
 * Persistent 3-line vertical architectural hairline guide system:
 * divider-left (outer left margin), divider-middle (exact 50% centerline), divider-right (outer right margin).
 * Automatically adapts hairline contrast between raw concrete and deep bunker sections,
 * and pulses Signal Crimson when a Hardstop gate trips.
 */
export function ArchitecturalGrid({
  tone = "concrete",
  pulseRed = false,
  className = "",
}: ArchitecturalGridProps) {
  const lineColor = pulseRed
    ? "var(--signal-red)"
    : tone === "bunker"
      ? "var(--rule-dark)"
      : "var(--rule-light)";

  return (
    <div aria-hidden="true" className={`arch-guides ${className}`}>
      <div className="arch-guide-inner">
        <div
          className="arch-divider-left"
          style={{ backgroundColor: lineColor }}
        />
        <div
          className="arch-divider-middle hidden md:block"
          style={{ backgroundColor: lineColor }}
        />
        <div
          className="arch-divider-right"
          style={{ backgroundColor: lineColor }}
        />
      </div>
    </div>
  );
}
