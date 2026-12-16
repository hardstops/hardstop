"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";

/**
 * Desktop-only (pointer: fine) minimal Signal Crimson architectural cursor badge.
 * Tracks smoothly via gsap.quickTo when hovering [data-cursor] interactive elements
 * without hiding the native pointer on inputs or buttons.
 */
export function PrecisionCursor() {
  const badgeRef = useRef<HTMLDivElement | null>(null);
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const el = badgeRef.current;
    if (!finePointer || reducedMotion || !el) return;

    const xTo = gsap.quickTo(el, "x", { duration: 0.22, ease: "power3.out" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.22, ease: "power3.out" });

    const onMove = (e: PointerEvent) => {
      xTo(e.clientX + 14);
      yTo(e.clientY + 14);

      const target = e.target as HTMLElement | null;
      const cursorHost = target?.closest<HTMLElement>("[data-cursor]");
      const nextLabel = cursorHost?.getAttribute("data-cursor") || null;
      setLabel(nextLabel);
    };

    const onLeaveWindow = () => setLabel(null);

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeaveWindow);

    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseleave", onLeaveWindow);
    };
  }, []);

  return (
    <div
      ref={badgeRef}
      aria-hidden="true"
      className={`pointer-events-none fixed left-0 top-0 z-[70] hidden md:flex items-center justify-center border border-[var(--signal-red)] bg-[var(--signal-red)] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-[#F4F4F5] transition-opacity duration-150 ${
        label ? "opacity-100" : "opacity-0"
      }`}
    >
      {label ?? ""}
    </div>
  );
}
