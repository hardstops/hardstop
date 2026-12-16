import React from "react";

interface BrandMarkProps {
  className?: string;
  size?: number;
  variant?: "dark" | "concrete";
}

/**
 * Hardstop Protocol geometric mark:
 * Horizontal execution bar severed by a vertical #FF2A3D hardstop barrier inside a sharp bracket.
 */
export function BrandMark({
  className = "",
  size = 24,
  variant = "dark",
}: BrandMarkProps) {
  const bg = variant === "concrete" ? "#141517" : "#141517";
  const bracket = "#F4F4F5";
  const barMuted = "#666D7A";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" fill={bg} />
      <path
        d="M4.5 6.5H10.5V8.75H6.75V23.25H10.5V25.5H4.5V6.5Z"
        fill={bracket}
      />
      <path
        d="M27.5 6.5H21.5V8.75H25.25V23.25H21.5V25.5H27.5V6.5Z"
        fill={bracket}
      />
      <rect x="8.5" y="14.5" width="5.5" height="3" fill={bracket} />
      <rect x="19.5" y="14.5" width="4" height="3" fill={barMuted} />
      <rect x="15.25" y="6.5" width="2.75" height="19" fill="#FF2A3D" />
    </svg>
  );
}
