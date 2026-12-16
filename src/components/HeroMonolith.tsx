"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ArchitecturalGrid } from "@/components/ArchitecturalGrid";
import { BrutalistPlate } from "@/components/BrutalistPlate";
import { formatCountdown } from "@/lib/protocol/session-clock";
import type { LiveTelemetry } from "@/lib/protocol/types";

interface HeroMonolithProps {
  telemetry: LiveTelemetry | null;
  hasHeroPlateFile: boolean;
}

export function HeroMonolith({
  telemetry,
  hasHeroPlateFile,
}: HeroMonolithProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const bgPlateRef = useRef<HTMLDivElement | null>(null);
  const [countdown, setCountdown] = useState<string>("--:--:--");

  // Live 1s NYSE bell countdown
  useEffect(() => {
    if (!telemetry?.session) return;
    const baseSec = telemetry.session.countdownSec;
    const startMs = Date.now();

    const tick = () => {
      const elapsed = Math.floor((Date.now() - startMs) / 1000);
      setCountdown(formatCountdown(Math.max(0, baseSec - elapsed)));
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [telemetry?.session]);

  // GSAP Hero Load Choreography + subtle mouse parallax on continuous full-bleed photograph
  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduced) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".hero-line-inner",
        { yPercent: 100 },
        {
          yPercent: 0,
          duration: 0.78,
          stagger: 0.07,
          ease: "expo.out",
          clearProps: "transform",
        }
      );

      gsap.fromTo(
        ".hero-meta-stagger",
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.55,
          stagger: 0.08,
          delay: 0.14,
          ease: "power3.out",
          clearProps: "transform,opacity",
        }
      );
    }, heroRef);

    const bgEl = bgPlateRef.current;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    let onMove: ((e: PointerEvent) => void) | null = null;

    if (bgEl && finePointer) {
      const xTo = gsap.quickTo(bgEl, "x", {
        duration: 1.0,
        ease: "power3.out",
      });
      const yTo = gsap.quickTo(bgEl, "y", {
        duration: 1.0,
        ease: "power3.out",
      });

      onMove = (e: PointerEvent) => {
        const nx = (e.clientX / window.innerWidth - 0.5) * 2;
        const ny = (e.clientY / window.innerHeight - 0.5) * 2;
        xTo(-nx * 12);
        yTo(-ny * 8);
      };
      window.addEventListener("pointermove", onMove, { passive: true });
    }

    return () => {
      ctx.revert();
      if (onMove) window.removeEventListener("pointermove", onMove);
    };
  }, []);

  const sessionState = telemetry?.session.state ?? null;
  const sessionPillTone =
    sessionState === "REGULAR_OPEN"
      ? "border-[var(--signal-emerald)] text-[#0A7D56] bg-[var(--signal-emerald)]/12"
      : sessionState === "EXTENDED_HOURS"
        ? "border-[#B45309] text-[#92400E] bg-[var(--signal-amber)]/18"
        : sessionState === "SESSION_LOCKED"
          ? "border-[var(--signal-red)] text-[var(--signal-red)] bg-[var(--signal-red)]/10"
          : "border-[var(--rule-light)] text-[var(--ink-concrete-muted)] bg-transparent";

  return (
    <section
      id="top"
      ref={heroRef}
      className="relative w-full min-h-screen md:min-h-[clamp(860px,58vw,1180px)] overflow-hidden bg-[var(--bg-concrete)]"
    >
      {/* Continuous Full-Bleed 100vw x 100% Hero Photograph (Zero Seam, Full Tower Height) */}
      <div
        ref={bgPlateRef}
        className="pointer-events-none absolute inset-0 scale-[1.03] will-change-transform"
      >
        <BrutalistPlate
          variant="hero"
          src="/plates/hero-vault.webp"
          hasFile={hasHeroPlateFile}
          alt="Monochrome brutalist concrete tower horizon"
          className="h-full w-full object-cover object-bottom brightness-[1.08]"
        />
      </div>

      {/* Subtle feathered top-edge atmospheric blend harmonizing top sky with --bg-concrete */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-[16%]"
        style={{
          background:
            "linear-gradient(to bottom, var(--bg-concrete) 0%, transparent 100%)",
        }}
      />

      {/* Full-bleed 100vw 3-line vertical architectural hairline guides */}
      <ArchitecturalGrid tone="concrete" />

      {/* Upper ~52% Sky Zone — Edge-to-Edge Stepped Brutalist Lockup + Single-Line Subtitle + Hairline CTAs */}
      <div className="relative z-20 w-full px-4 pt-16 pb-10 md:px-5 md:pt-20 lg:px-6">
        <h1 className="hero-lockup w-full">
          <span className="block overflow-hidden py-[0.03em]">
            <span className="hero-line-inner block">AN AI TRADER</span>
          </span>
          <span className="block overflow-hidden py-[0.03em]">
            <span className="hero-line-inner block">WITH A HARDSTOP</span>
          </span>
          <span className="block overflow-hidden py-[0.03em]">
            <span className="hero-line-inner block">IT CANNOT BREAK.</span>
          </span>
        </h1>

        {/* Split Metadata Baseline Row — Single-Line Left Subtitle on >=1280px */}
        <div className="hero-meta-stagger mt-5 flex flex-col gap-3 border-t border-[var(--rule-light)] pt-4 xl:flex-row xl:items-baseline xl:justify-between xl:gap-6">
          <p className="text-[17px] leading-[1.3] font-medium tracking-[-0.015em] text-[var(--signal-red)] lg:text-[19px] xl:whitespace-nowrap">
            Immutable on-chain stop-loss gates for AI stock traders on Robinhood Chain
          </p>

          <div className="flex flex-wrap items-center gap-3 sm:gap-5 font-mono text-[12px] tracking-[0.04em] text-[var(--ink-concrete-muted)] shrink-0">
            <div className="flex items-center gap-4">
              <span className="text-[var(--ink-concrete)] font-medium">
                HardstopVault
              </span>
              <span>4663 — LIVE</span>
            </div>

            <div
              className={`inline-flex items-center gap-2 border px-2.5 py-1 text-[11px] font-medium ${sessionPillTone}`}
              title={
                telemetry?.session
                  ? `${telemetry.session.etTimeFormatted} · ${telemetry.session.nextBellLabel}`
                  : "NYSE Market Clock"
              }
            >
              <span>{sessionState ?? "SYNCING_CLOCK"}</span>
              <span className="opacity-50">·</span>
              <span>{countdown}</span>
            </div>
          </div>
        </div>

        {/* Two Compact Sharp 0px-Radius 1px Hairline CTAs */}
        <div className="hero-meta-stagger mt-5 flex flex-wrap items-center gap-3">
          <a
            href="#red-team"
            data-cursor="↓"
            className="inline-flex items-center gap-3 border border-[var(--signal-red)] bg-[var(--signal-red)] px-5 py-2.5 font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[#F4F4F5] hover:bg-[#141517] hover:border-[#141517] transition-colors"
          >
            <span>ATTACK THE BOT</span>
            <span aria-hidden="true">↓</span>
          </a>

          <Link
            href="/terminal"
            data-cursor="↗"
            className="inline-flex items-center gap-3 border border-[var(--ink-concrete)] bg-[var(--bg-concrete)]/35 px-5 py-2.5 font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-concrete)] hover:bg-[var(--ink-concrete)] hover:text-[#F4F4F5] transition-colors"
          >
            <span>OPEN /TERMINAL</span>
            <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
