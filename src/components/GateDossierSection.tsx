"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUpRight } from "lucide-react";
import { ArchitecturalGrid } from "@/components/ArchitecturalGrid";
import { BrutalistPlate, type PlateVariant } from "@/components/BrutalistPlate";

export interface GateDossierProps {
  id: string;
  sectionIndex: string;
  title: string;
  thresholdValue: string;
  invariantLabel: string;
  errorName: string;
  selector: string;
  plateVariant: Exclude<PlateVariant, "hero">;
  plateSrc: string;
  hasPlateFile: boolean;
  plateAlt: string;
  captionNumber: string;
  captionText: string;
  paragraphs: [string, string];
  presetId: string;
  surface: "light" | "concrete";
  onTriggerPreset: (presetId: string) => void;
}

export function GateDossierSection({
  id,
  sectionIndex,
  title,
  thresholdValue,
  invariantLabel,
  errorName,
  selector,
  plateVariant,
  plateSrc,
  hasPlateFile,
  plateAlt,
  captionNumber,
  captionText,
  paragraphs,
  presetId,
  surface,
  onTriggerPreset,
}: GateDossierProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const topRuleRef = useRef<HTMLDivElement | null>(null);
  const plateMediaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sectionEl = sectionRef.current;
    if (!sectionEl) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduced) return;

    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      if (topRuleRef.current) {
        gsap.fromTo(
          topRuleRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            duration: 0.85,
            ease: "expo.out",
            transformOrigin: "left center",
            scrollTrigger: {
              trigger: sectionEl,
              start: "top 88%",
              once: true,
            },
          }
        );
      }

      if (plateMediaRef.current) {
        gsap.fromTo(
          plateMediaRef.current,
          { opacity: 0.88 },
          {
            opacity: 1,
            duration: 0.8,
            ease: "power3.out",
            clearProps: "opacity",
            scrollTrigger: {
              trigger: plateMediaRef.current,
              start: "top 86%",
              once: true,
            },
          }
        );

        // Preserve full natural 16:9 height with scale: 1.06 parallax inside overflow-hidden frame
        gsap.fromTo(
          plateMediaRef.current,
          { yPercent: -3, scale: 1.06 },
          {
            yPercent: 3,
            scale: 1.06,
            ease: "none",
            scrollTrigger: {
              trigger: plateMediaRef.current.parentElement,
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          }
        );
      }
    }, sectionRef);

    return () => {
      ctx.revert();
    };
  }, []);

  const surfaceVar =
    surface === "light" ? "var(--bg-concrete-light)" : "var(--bg-concrete)";
  const bgClass =
    surface === "light"
      ? "bg-[var(--bg-concrete-light)]"
      : "bg-[var(--bg-concrete)]";

  return (
    <section
      id={id}
      ref={sectionRef}
      className={`relative w-full overflow-hidden ${bgClass} text-[var(--ink-concrete)]`}
    >
      {/* Animated 1px Top Hairline Rule */}
      <div
        ref={topRuleRef}
        aria-hidden="true"
        className="h-px w-full bg-[var(--rule-light)]"
      />

      <ArchitecturalGrid tone="concrete" />

      {/* Top Dossier Header & Metadata — Tight Architectural Edge Gutters */}
      <div className="relative z-20 w-full px-4 pt-12 pb-8 md:px-5 md:pt-16 md:pb-10 lg:px-6">
        <div className="grid grid-cols-1 gap-y-6 md:grid-cols-12 md:gap-x-6">
          {/* Left: Giant Stepped Brutalist Gate Title */}
          <div className="md:col-span-6 md:pr-6">
            <div className="mb-2 font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--signal-red)]">
              DOSSIER {sectionIndex}
            </div>
            <h2 className="font-display text-[32px] sm:text-[44px] lg:text-[56px] font-bold uppercase tracking-[-0.02em] leading-[0.92] text-[var(--ink-concrete)]">
              {title}
            </h2>
          </div>

          {/* Right: Giant Tabular Numeric Threshold */}
          <div className="md:col-span-6 md:pl-6 flex flex-col justify-end md:items-start">
            <div className="mb-1.5 font-mono text-[10.5px] uppercase tracking-[0.1em] text-[var(--ink-concrete-muted)]">
              ACTIVE POLICY CEILING
            </div>
            <div className="font-display text-[38px] sm:text-[52px] lg:text-[66px] font-bold tracking-[-0.02em] leading-[0.9] text-[var(--signal-red)] tabular">
              {thresholdValue}
            </div>
          </div>

          {/* Row 2: Two Metadata Columns */}
          <div className="md:col-span-6 border-t border-[var(--rule-light)] pt-4 md:pr-6">
            <div className="grid grid-cols-12 gap-3 text-[14px]">
              <div className="col-span-4 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-concrete-muted)]">
                Invariant
              </div>
              <div className="col-span-8 font-medium leading-[1.4] text-[var(--ink-concrete)]">
                {invariantLabel}
              </div>
            </div>
          </div>

          <div className="md:col-span-6 border-t border-[var(--rule-light)] pt-4 md:pl-6">
            <div className="grid grid-cols-12 gap-3 text-[14px]">
              <div className="col-span-4 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-concrete-muted)]">
                Revert Selector
              </div>
              <div className="col-span-8 flex flex-wrap items-center justify-between gap-2">
                <a
                  href="/api/policy.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cursor="↗"
                  className="inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold text-[var(--signal-red)] hover:opacity-75 transition-opacity break-all"
                >
                  <span>
                    {errorName} ({selector})
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </a>

                <button
                  type="button"
                  onClick={() => onTriggerPreset(presetId)}
                  data-cursor="↑"
                  className="border border-[var(--ink-concrete)] bg-transparent px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-concrete)] hover:bg-[var(--ink-concrete)] hover:text-[#F4F4F5] cursor-pointer transition-colors"
                >
                  Test Rule ↑
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Bleed 100vw, Full Natural 16:9 Architectural Plate (Zero Horizontal Padding, Zero Height Clip) */}
      <figure className="relative z-20 w-full">
        <div
          data-cursor="+"
          className="relative w-full aspect-[16/9] overflow-hidden bg-[var(--bg-concrete)]"
        >
          <div
            ref={plateMediaRef}
            className="h-full w-full will-change-transform"
          >
            <BrutalistPlate
              variant={plateVariant}
              src={plateSrc}
              hasFile={hasPlateFile}
              alt={plateAlt}
              className="h-full w-full object-cover"
            />
          </div>

          {/* Feathered top-edge sky blend harmonizing overcast photograph sky with concrete background */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[14%]"
            style={{
              background: `linear-gradient(to bottom, ${surfaceVar} 0%, transparent 100%)`,
            }}
          />
        </div>

        {/* Bottom Caption + 2-Column Technical Solidity Prose aligned cleanly with tight edge gutters */}
        <div className="w-full px-4 pt-6 pb-14 md:px-5 md:pt-8 md:pb-20 lg:px-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:gap-x-6">
            <figcaption className="md:col-span-4 font-mono text-[12px] leading-[1.5] text-[var(--ink-concrete-muted)]">
              <span className="block text-[var(--signal-red)] font-bold">
                {captionNumber}
              </span>
              <span className="mt-1 block text-[var(--ink-concrete)]">
                {captionText}
              </span>
            </figcaption>

            <div className="md:col-span-8 md:pl-6 grid grid-cols-1 gap-6 sm:grid-cols-2 text-[16.5px] leading-[1.52] tracking-[-0.01em] text-[var(--ink-concrete)]">
              <p>{paragraphs[0]}</p>
              <p className="text-[var(--ink-concrete)]/82">{paragraphs[1]}</p>
            </div>
          </div>
        </div>
      </figure>
    </section>
  );
}
