"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Radio } from "lucide-react";
import { ArchitecturalGrid } from "@/components/ArchitecturalGrid";
import { IndexDrawer } from "@/components/IndexDrawer";
import { MinimalChrome } from "@/components/MinimalChrome";
import { PrecisionCursor } from "@/components/PrecisionCursor";
import { VaultBunkerConsole } from "@/components/VaultBunkerConsole";
import {
  BLOCKSCOUT_URL,
  formatTokenAddressShort,
  HARDSTOP_VAULT_ADDRESS,
  ZERO_ADDRESS,
  type SerializedOnChainPolicy,
} from "@/lib/contracts/hardstopVault";
import { formatCountdown } from "@/lib/protocol/session-clock";
import type { LiveTelemetry } from "@/lib/protocol/types";
import { useWallet } from "@/lib/wallet/provider";

const FALLBACK_POLICY: SerializedOnChainPolicy = {
  maxTradeUsd: 1000,
  maxDailySpendUsd: 3000,
  maxDailyLossPct: 5,
  maxSlippagePct: 2,
  maxLeverageX: 1,
  agentOperator: ZERO_ADDRESS,
  killSwitchActive: false,
  configured: true,
  allowedTokens: ["NVDA", "TSLA", "MSTR", "SPY", "AAPL"],
};

export function TerminalWorkspace() {
  const { activeVault } = useWallet();
  const [telemetry, setTelemetry] = useState<LiveTelemetry | null>(null);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<string>("--:--:--");
  const [indexOpen, setIndexOpen] = useState<boolean>(false);
  const [pulseHairlinesRed, setPulseHairlinesRed] = useState<boolean>(false);

  const pulseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!telemetry?.session) return;
    const baseSec = telemetry.session.countdownSec;
    const syncedMs = Date.now();
    const tick = () => {
      const elapsed = Math.floor((Date.now() - syncedMs) / 1000);
      setCountdown(formatCountdown(Math.max(0, baseSec - elapsed)));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [telemetry?.session]);

  const triggerHairlinePulse = useCallback(() => {
    if (pulseTimeoutRef.current) clearTimeout(pulseTimeoutRef.current);
    setPulseHairlinesRed(true);
    pulseTimeoutRef.current = setTimeout(() => {
      setPulseHairlinesRed(false);
    }, 520);
  }, []);

  const fetchTelemetry = useCallback(async () => {
    try {
      const res = await fetch("/api/telemetry", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setTelemetryError(data?.message || `HTTP ${res.status}`);
        return;
      }
      setTelemetry(data as LiveTelemetry);
      setTelemetryError(null);
    } catch (err) {
      setTelemetryError(
        err instanceof Error ? err.message : "Telemetry unreachable"
      );
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(() => {
      void fetchTelemetry();
    }, 0);
    const interval = setInterval(() => {
      void fetchTelemetry();
    }, 15_000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
      if (pulseTimeoutRef.current) clearTimeout(pulseTimeoutRef.current);
    };
  }, [fetchTelemetry]);

  const sessionState = telemetry?.session.state ?? "SYNCING";
  const activePolicy = activeVault?.policy ?? FALLBACK_POLICY;

  return (
    <div className="relative min-h-screen w-full flex flex-col bg-[var(--bg-bunker)] text-[var(--ink-bunker)] pt-12">
      <PrecisionCursor />

      <MinimalChrome
        blockNumber={telemetry?.chain.blockNumber ?? null}
        telemetryError={telemetryError}
        indexOpen={indexOpen}
        onToggleIndex={() => setIndexOpen((prev) => !prev)}
        variant="bunker"
      />

      <IndexDrawer
        open={indexOpen}
        onClose={() => setIndexOpen(false)}
        activePolicy={activePolicy}
        currentPath="/terminal"
      />

      <ArchitecturalGrid tone="bunker" pulseRed={pulseHairlinesRed} />

      {/* Bunker Sub-Header Telemetry Bar */}
      <div className="relative z-20 border-b border-[var(--rule-dark)] bg-[var(--bg-bunker-elevated)]">
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-2.5 md:px-5 lg:px-6 font-mono text-[11px]">
          <div className="flex flex-wrap items-center gap-3 text-[var(--ink-bunker-muted)]">
            <Link
              href="/"
              className="sm:hidden text-[var(--ink-bunker)] hover:text-[var(--signal-red)]"
            >
              ← MONOGRAPH
            </Link>
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-bunker)]">
              <Radio className="h-3 w-3 text-[var(--signal-emerald)]" />
              <span>BUNKER TERMINAL</span>
            </span>
            <span className="opacity-30">|</span>
            <span>
              GAS{" "}
              <strong className="text-[var(--ink-bunker)]">
                {telemetry
                  ? `${telemetry.chain.gasPriceGwei.toFixed(4)} gwei`
                  : "--"}
              </strong>
            </span>
            <span className="opacity-30">|</span>
            <span
              className={
                sessionState === "REGULAR_OPEN"
                  ? "text-[var(--signal-emerald)]"
                  : sessionState === "EXTENDED_HOURS"
                    ? "text-[var(--signal-amber)]"
                    : "text-[var(--signal-red)]"
              }
            >
              NYSE {sessionState} · {countdown}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={`${BLOCKSCOUT_URL}/address/${HARDSTOP_VAULT_ADDRESS}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1 border border-[var(--rule-dark)] bg-[var(--bg-bunker)] px-2.5 py-1 text-[10.5px] text-[var(--signal-emerald)] hover:border-[var(--signal-emerald)] transition-colors"
            >
              <span>Vault {formatTokenAddressShort(HARDSTOP_VAULT_ADDRESS)}</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>

            <a
              href="/api/policy.json"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1 border border-[var(--rule-dark)] bg-[var(--bg-bunker)] px-2.5 py-1 text-[10.5px] text-[var(--ink-bunker-muted)] hover:text-[var(--ink-bunker)] transition-colors"
            >
              <span>policy.json</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>

            <a
              href="/api/mcp"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1 border border-[var(--rule-dark)] bg-[var(--bg-bunker)] px-2.5 py-1 text-[10.5px] text-[var(--ink-bunker-muted)] hover:text-[var(--ink-bunker)] transition-colors"
            >
              <span>/api/mcp</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Main Full-Bleed Bunker Workspace */}
      <main id="red-team" className="relative z-20 flex-1">
        <VaultBunkerConsole
          telemetry={telemetry}
          sectionTag="DEDICATED BUNKER TERMINAL · /TERMINAL"
          heading="HardstopVault Live Control & AI Trader"
          onBlockedPulse={triggerHairlinePulse}
        />
      </main>

      {/* Compact Bunker Footer */}
      <footer className="relative z-20 border-t border-[var(--rule-dark)] bg-[var(--bg-bunker)]">
        <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-5 md:px-5 lg:px-6 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--ink-bunker-muted)]">
          <span className="text-[var(--ink-bunker)] font-semibold">
            HARDSTOP VAULT · BUNKER TERMINAL
          </span>
          <span>
            ROBINHOOD CHAIN · 4663 · NON-CUSTODIAL ON-CHAIN GUARDRAILS
          </span>
        </div>
      </footer>
    </div>
  );
}
