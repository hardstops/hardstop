"use client";

import React from "react";

export type PlateVariant = "hero" | "order-cap" | "loss-breaker" | "allowlist";

interface BrutalistPlateProps {
  variant: PlateVariant;
  src?: string;
  hasFile?: boolean;
  alt: string;
  className?: string;
}

/**
 * Renders either a local high-contrast architectural plate from /public/plates/
 * when present, or a crisp procedural monochrome brutalist SVG composition
 * with architectural film-grain texture (zero external hotlinks, zero 404s).
 */
export function BrutalistPlate({
  variant,
  src,
  hasFile = false,
  alt,
  className = "",
}: BrutalistPlateProps) {
  if (hasFile && src) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={alt}
        className={`block h-full w-full object-cover grayscale contrast-[1.04] ${className}`}
      />
    );
  }

  if (variant === "hero") {
    return (
      <svg
        viewBox="0 0 1600 480"
        preserveAspectRatio="xMidYMax slice"
        role="img"
        aria-label={alt}
        className={`block h-full w-full ${className}`}
      >
        <defs>
          <linearGradient id="heroFogFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D8DADC" stopOpacity="1" />
            <stop offset="28%" stopColor="#D8DADC" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#D8DADC" stopOpacity="0" />
          </linearGradient>
          <pattern
            id="ribbedConcrete"
            width="12"
            height="12"
            patternUnits="userSpaceOnUse"
          >
            <rect width="12" height="12" fill="#2A2D32" />
            <rect x="0" y="0" width="4" height="12" fill="#1C1E22" />
            <rect x="8" y="0" width="1" height="12" fill="#41454D" />
          </pattern>
          <pattern
            id="cofferGrid"
            width="28"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <rect width="28" height="20" fill="#50545C" />
            <rect x="3" y="3" width="22" height="14" fill="#1B1D21" />
            <rect x="3" y="3" width="22" height="3" fill="#0F1012" />
          </pattern>
          <filter id="archGrain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.85"
              numOctaves="2"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncA type="linear" slope="0.09" />
            </feComponentTransfer>
          </filter>
        </defs>

        {/* Distant fog silhouette range */}
        <polygon
          points="0,480 0,340 140,340 140,295 270,295 270,355 430,355 430,275 560,275 560,335 760,335 760,290 920,290 920,348 1110,348 1110,255 1295,255 1295,330 1465,330 1465,285 1600,285 1600,480"
          fill="#B6BAC0"
        />

        {/* Mid-ground monolithic slab complex */}
        <rect x="42" y="250" width="210" height="230" fill="#7D828A" />
        <rect x="64" y="272" width="166" height="168" fill="url(#cofferGrid)" opacity="0.65" />
        <rect x="42" y="250" width="210" height="14" fill="#3D4047" />

        {/* Left-center cantilevered vault tower */}
        <rect x="310" y="138" width="176" height="342" fill="#34373D" />
        <rect x="310" y="138" width="44" height="342" fill="#1F2126" />
        <rect x="354" y="156" width="112" height="290" fill="url(#cofferGrid)" />
        {/* Dramatic cantilevered concrete crown */}
        <polygon points="282,138 514,138 514,170 486,170 486,154 310,154 310,170 282,170" fill="#1B1D21" />
        <rect x="282" y="134" width="232" height="5" fill="#5D626B" />

        {/* Twin connected gate bridge monolith (center-right focal mass) */}
        <rect x="780" y="110" width="118" height="370" fill="#23262B" />
        <rect x="780" y="110" width="32" height="370" fill="#141517" />
        <rect x="818" y="132" width="68" height="320" fill="url(#ribbedConcrete)" />

        <rect x="970" y="148" width="124" height="332" fill="#2D3036" />
        <rect x="970" y="148" width="36" height="332" fill="#181A1E" />
        <rect x="1012" y="170" width="72" height="284" fill="url(#cofferGrid)" />

        {/* Overhead concrete sky-bridge truss */}
        <rect x="762" y="182" width="350" height="44" fill="#181A1E" />
        <rect x="762" y="182" width="350" height="7" fill="#595E67" />
        <rect x="898" y="196" width="72" height="18" fill="#D8DADC" opacity="0.22" />

        {/* Cylindrical brutalist radar / turret crown */}
        <rect x="816" y="74" width="46" height="36" fill="#2D3036" />
        <rect x="816" y="74" width="14" height="36" fill="#141517" />
        <rect x="802" y="66" width="74" height="9" fill="#1A1C20" />

        {/* Right stepped concrete buttress block */}
        <rect x="1195" y="210" width="255" height="270" fill="#464A52" />
        <rect x="1195" y="210" width="52" height="270" fill="#24272C" />
        <rect x="1258" y="232" width="176" height="220" fill="url(#cofferGrid)" opacity="0.82" />
        <polygon points="1450,260 1560,260 1600,310 1600,480 1450,480" fill="#2B2E34" />

        {/* Low foreground concrete plinth & shadow band */}
        <rect x="0" y="424" width="1600" height="56" fill="#141517" />
        <rect x="0" y="420" width="1600" height="4" fill="#555A63" />

        {/* Precision atmospheric fog blend into upper concrete canvas */}
        <rect x="0" y="0" width="1600" height="165" fill="url(#heroFogFade)" />

        {/* Subtle photographic grain overlay */}
        <rect x="0" y="0" width="1600" height="480" filter="url(#archGrain)" />
      </svg>
    );
  }

  if (variant === "order-cap") {
    return (
      <svg
        viewBox="0 0 1400 720"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={alt}
        className={`block h-full w-full ${className}`}
      >
        <defs>
          <pattern
            id="p1Coffer"
            width="40"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <rect width="40" height="28" fill="#444850" />
            <rect x="4" y="4" width="32" height="20" fill="#191B1F" />
            <rect x="4" y="4" width="32" height="5" fill="#0D0E10" />
          </pattern>
          <filter id="p1Grain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.75"
              numOctaves="2"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncA type="linear" slope="0.08" />
            </feComponentTransfer>
          </filter>
        </defs>

        {/* Bright overcast brutalist sky */}
        <rect width="1400" height="720" fill="#C9CDD2" />

        {/* Massive horizontal cantilevered concrete ceiling slab */}
        <polygon points="0,120 1120,175 1120,310 0,340" fill="#2B2E34" />
        <polygon points="0,120 1120,175 1120,192 0,145" fill="#636872" />
        <polygon points="0,305 1120,282 1120,310 0,340" fill="#141517" />

        {/* Deep underside coffered structural bays */}
        <polygon points="80,220 1050,235 1050,290 80,305" fill="url(#p1Coffer)" />

        {/* Vertical load-bearing arresting pier */}
        <rect x="260" y="305" width="230" height="415" fill="#1E2025" />
        <rect x="490" y="295" width="120" height="425" fill="#595E68" />
        <rect x="285" y="340" width="180" height="380" fill="url(#p1Coffer)" opacity="0.7" />

        {/* Right sheer stop wall arresting the cantilever */}
        <rect x="1080" y="0" width="320" height="720" fill="#16181C" />
        <rect x="1080" y="0" width="22" height="720" fill="#FF2A3D" opacity="0.88" />
        <rect x="1124" y="54" width="240" height="620" fill="url(#p1Coffer)" opacity="0.55" />

        {/* Shadow cast across concrete plaza */}
        <polygon points="0,630 1080,585 1080,720 0,720" fill="#23262C" />
        <line x1="0" y1="585" x2="1080" y2="585" stroke="#141517" strokeWidth="2" />

        {/* Subtle elevation datum lines */}
        <line x1="60" y1="68" x2="1040" y2="68" stroke="#141517" strokeOpacity="0.22" strokeDasharray="6 6" />
        <text x="64" y="56" fill="#141517" fillOpacity="0.58" fontFamily="monospace" fontSize="14" letterSpacing="2">
          ELEV. 07 // MAX TRADE CAP · $1,000 CEILING
        </text>
        <rect width="1400" height="720" filter="url(#p1Grain)" />
      </svg>
    );
  }

  if (variant === "loss-breaker") {
    return (
      <svg
        viewBox="0 0 1400 720"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={alt}
        className={`block h-full w-full ${className}`}
      >
        <defs>
          <pattern
            id="p2Slats"
            width="24"
            height="64"
            patternUnits="userSpaceOnUse"
          >
            <rect width="24" height="64" fill="#32353C" />
            <rect x="0" y="0" width="8" height="64" fill="#16181B" />
            <rect x="18" y="0" width="2" height="64" fill="#5D626C" />
          </pattern>
          <filter id="p2Grain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.8"
              numOctaves="2"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncA type="linear" slope="0.09" />
            </feComponentTransfer>
          </filter>
        </defs>

        {/* Raw concrete sky */}
        <rect width="1400" height="720" fill="#C4C8CE" />

        {/* Left monumental blast-wall monolith */}
        <rect x="0" y="80" width="668" height="640" fill="#272A30" />
        <rect x="44" y="130" width="580" height="530" fill="url(#p2Slats)" />
        <rect x="0" y="80" width="668" height="24" fill="#575C66" />

        {/* Right monumental blast-wall monolith */}
        <rect x="732" y="80" width="668" height="640" fill="#1E2025" />
        <rect x="776" y="130" width="580" height="530" fill="url(#p2Slats)" opacity="0.85" />
        <rect x="732" y="80" width="668" height="24" fill="#464B54" />

        {/* Deep vertical circuit-breaker chasm / latch seam */}
        <rect x="668" y="0" width="64" height="720" fill="#0E0F12" />
        <rect x="698" y="80" width="4" height="640" fill="#FF2A3D" />

        {/* Horizontal lock-bar spanning the chasm */}
        <rect x="520" y="340" width="360" height="44" fill="#141517" />
        <rect x="520" y="340" width="360" height="6" fill="#7D838E" />
        <rect x="676" y="352" width="48" height="20" fill="#FF2A3D" />

        {/* Datum annotation */}
        <text x="48" y="54" fill="#141517" fillOpacity="0.62" fontFamily="monospace" fontSize="14" letterSpacing="2">
          ELEV. 10 // DAILY CAP & SLIPPAGE GUARD · 2% MAX SLIPPAGE
        </text>
        <rect width="1400" height="720" filter="url(#p2Grain)" />
      </svg>
    );
  }

  // variant === "allowlist"
  const pylons = [
    { x: 110, label: "NVDA", h: 490 },
    { x: 356, label: "TSLA", h: 525 },
    { x: 602, label: "MSTR", h: 465 },
    { x: 848, label: "SPY", h: 545 },
    { x: 1094, label: "AAPL", h: 505 },
  ];

  return (
    <svg
      viewBox="0 0 1400 720"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={alt}
      className={`block h-full w-full ${className}`}
    >
      <defs>
        <pattern
          id="p3Rib"
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <rect width="16" height="16" fill="#3B3F47" />
          <rect x="0" y="0" width="5" height="16" fill="#1D2024" />
        </pattern>
        <filter id="p3Grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="2"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.08" />
          </feComponentTransfer>
        </filter>
      </defs>

      {/* Overcast architectural sky */}
      <rect width="1400" height="720" fill="#CFD3D8" />

      {/* Ground plinth */}
      <rect x="0" y="610" width="1400" height="110" fill="#1C1E22" />
      <rect x="0" y="604" width="1400" height="6" fill="#6D737E" />

      {/* Five canonical concrete pylons */}
      {pylons.map((p) => {
        const y = 604 - p.h;
        return (
          <g key={p.label}>
            {/* Cast diagonal shadow */}
            <polygon
              points={`${p.x + 170},${y + 30} ${p.x + 215},${y + 62} ${p.x + 215},604 ${p.x + 170},604`}
              fill="#9AA0A8"
            />
            {/* Main concrete column */}
            <rect x={p.x} y={y} width="170" height={p.h} fill="#2A2D33" />
            {/* Left shaded flange */}
            <rect x={p.x} y={y} width="38" height={p.h} fill="#141517" />
            {/* Ribbed interior face */}
            <rect x={p.x + 48} y={y + 24} width="108" height={p.h - 48} fill="url(#p3Rib)" />
            {/* Top cap */}
            <rect x={p.x - 8} y={y} width="186" height="12" fill="#141517" />
            {/* Inscribed ticker stamp on plinth */}
            <text
              x={p.x + 85}
              y="664"
              textAnchor="middle"
              fill="#F4F4F5"
              fillOpacity="0.86"
              fontFamily="monospace"
              fontSize="16"
              fontWeight="700"
              letterSpacing="3"
            >
              {p.label}
            </text>
          </g>
        );
      })}

      {/* Datum annotation */}
      <text x="48" y="52" fill="#141517" fillOpacity="0.62" fontFamily="monospace" fontSize="14" letterSpacing="2">
        ELEV. 04 // CANONICAL 4663 STOCK ALLOWLIST · EXACT CONTRACT ADDRESS PINNING
      </text>
      <rect width="1400" height="720" filter="url(#p3Grain)" />
    </svg>
  );
}
