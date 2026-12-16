"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArchitecturalFooter } from "@/components/ArchitecturalFooter";
import { ArchitecturalGrid } from "@/components/ArchitecturalGrid";
import { GateDossierSection } from "@/components/GateDossierSection";
import { GateLedgerSection } from "@/components/GateLedgerSection";
import { HeroMonolith } from "@/components/HeroMonolith";
import { IndexDrawer } from "@/components/IndexDrawer";
import { MinimalChrome } from "@/components/MinimalChrome";
import { PolicyBuilderSection } from "@/components/PolicyBuilderSection";
import { PrecisionCursor } from "@/components/PrecisionCursor";
import {
  AI_TEST_SCENARIOS,
  VaultBunkerConsole,
  type VaultBunkerConsoleHandle,
} from "@/components/VaultBunkerConsole";
import {
  computeErrorSelector,
  ZERO_ADDRESS,
  type SerializedOnChainPolicy,
} from "@/lib/contracts/hardstopVault";
import type { LiveTelemetry } from "@/lib/protocol/types";
import { useWallet } from "@/lib/wallet/provider";

export interface PlateAvailability {
  hero: boolean;
  orderCap: boolean;
  lossBreaker: boolean;
  allowlist: boolean;
}

interface HardstopConsoleProps {
  plateAvailability: PlateAvailability;
}

const FALLBACK_DEMO_POLICY: SerializedOnChainPolicy = {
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

const MAX_TRADE_SELECTOR = computeErrorSelector(
  "Hardstop__MaxTradeExceeded(uint256,uint256)"
);
const SLIPPAGE_SELECTOR = computeErrorSelector(
  "Hardstop__SlippageTooHigh(uint256,uint8)"
);
const TOKEN_ALLOWLIST_SELECTOR = computeErrorSelector(
  "Hardstop__TokenNotAllowed(address)"
);

export function HardstopConsole({ plateAvailability }: HardstopConsoleProps) {
  const { activeVault } = useWallet();
  const [telemetry, setTelemetry] = useState<LiveTelemetry | null>(null);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);
  const [indexOpen, setIndexOpen] = useState<boolean>(false);
  const [pulseHairlinesRed, setPulseHairlinesRed] = useState<boolean>(false);

  const bunkerRef = useRef<VaultBunkerConsoleHandle | null>(null);
  const pulseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activePolicy = activeVault?.policy ?? FALLBACK_DEMO_POLICY;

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

  const handleDossierTestRule = (promptText: string) => {
    bunkerRef.current?.runAgentPrompt(promptText);
    const el = document.getElementById("red-team");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-concrete)] text-[var(--ink-concrete)]">
      <PrecisionCursor />

      <MinimalChrome
        blockNumber={telemetry?.chain.blockNumber ?? null}
        telemetryError={telemetryError}
        indexOpen={indexOpen}
        onToggleIndex={() => setIndexOpen((prev) => !prev)}
        variant="monograph"
      />

      <IndexDrawer
        open={indexOpen}
        onClose={() => setIndexOpen(false)}
        activePolicy={activePolicy}
        currentPath="/"
      />

      <main className="flex-1">
        {/* 00 — Full-Bleed Brutalist Hero */}
        <HeroMonolith
          telemetry={telemetry}
          hasHeroPlateFile={plateAvailability.hero}
        />

        {/* 01 — Deep Bunker Inset: 3-Step On-Chain Vault & Live AI Trader */}
        <section
          id="red-team"
          className="relative w-full border-y border-[var(--rule-light)] bg-[var(--bg-bunker)] text-[var(--ink-bunker)]"
        >
          <ArchitecturalGrid tone="bunker" pulseRed={pulseHairlinesRed} />

          <div className="relative z-20">
            <VaultBunkerConsole
              ref={bunkerRef}
              telemetry={telemetry}
              onBlockedPulse={triggerHairlinePulse}
            />
          </div>
        </section>

        {/* 02 — Dossier 01: MAX TRADE CAP & 1X SPOT LEVERAGE GUARD */}
        <GateDossierSection
          id="gate-07"
          sectionIndex="02"
          title="MAX TRADE CAP"
          thresholdValue={`$${activePolicy.maxTradeUsd.toLocaleString("en-US")}`}
          invariantLabel="Every ETH or USDG trade is valued on-chain via WETH/USDG slot0() and rejected if it exceeds maxTradeUsdg or requests leverage above 1x."
          errorName="Hardstop__MaxTradeExceeded"
          selector={MAX_TRADE_SELECTOR}
          plateVariant="order-cap"
          plateSrc="/plates/plate-01-order-cap.webp"
          hasPlateFile={plateAvailability.orderCap}
          plateAlt="Monumental brutalist cantilever beam arrested by a sheer concrete stop wall"
          captionNumber="01"
          captionText="On-chain per-trade dollar cap and 1x spot leverage barrier inside HardstopVault"
          paragraphs={[
            "Autonomous trading agents can be jailbroken into requesting oversized positions or 10x leverage on thin equity pools. HardstopVault never trusts a caller-supplied dollar estimate — it reads live Uniswap V3 pool pricing directly on-chain.",
            "Any order exceeding maxTradeUsdg or requesting leverage above your 1x spot limit reverts atomically with Hardstop__MaxTradeExceeded or Hardstop__LeverageBlocked before a single wei leaves your vault.",
          ]}
          presetId={AI_TEST_SCENARIOS[1].prompt}
          surface="light"
          onTriggerPreset={handleDossierTestRule}
        />

        {/* 03 — Dossier 02: MAX SLIPPAGE & 24-HOUR DAILY CAP */}
        <GateDossierSection
          id="gate-10"
          sectionIndex="03"
          title="MAX SLIPPAGE & DAILY CAP"
          thresholdValue={`${activePolicy.maxSlippagePct}% · $${activePolicy.maxDailySpendUsd.toLocaleString("en-US")}`}
          invariantLabel="On-chain spot slippage must stay within maxSlippagePct and rolling 24-hour spend must stay inside maxDailySpendUsdg (tracked by Arbitrum Orbit block.timestamp)."
          errorName="Hardstop__SlippageTooHigh"
          selector={SLIPPAGE_SELECTOR}
          plateVariant="loss-breaker"
          plateSrc="/plates/plate-02-loss-breaker.webp"
          hasPlateFile={plateAvailability.lossBreaker}
          plateAlt="Monolithic twin-core concrete circuit breaker wall divided by a vertical crimson seam"
          captionNumber="02"
          captionText="On-chain slot0() slippage ceiling and 24-hour rolling spending barrier"
          paragraphs={[
            "Sandwich attacks and runaway retry loops drain trading accounts when agents submit loose market orders. HardstopVault quotes expectedNetOut directly from the target Uniswap V3 pool's slot0() price net of pool fees and rejects loose minAmountOut bounds.",
            "Cumulative spend resets automatically every 86,400 seconds via block.timestamp. If the owner trips the emergency Kill Switch, all trading freezes immediately while 100% owner ETH and USDG withdrawal stays unlocked.",
          ]}
          presetId={AI_TEST_SCENARIOS[3].prompt}
          surface="concrete"
          onTriggerPreset={handleDossierTestRule}
        />

        {/* 04 — Dossier 03: VERIFIED STOCK ALLOWLIST */}
        <GateDossierSection
          id="gate-04"
          sectionIndex="04"
          title="VERIFIED STOCK ALLOWLIST"
          thresholdValue={`${activePolicy.allowedTokens.length} STOCKS`}
          invariantLabel="Swaps execute only against factory-verified Uniswap V3 pools for pinned Robinhood Chain (4663) stock contracts, delivering bought equities straight to the owner wallet."
          errorName="Hardstop__TokenNotAllowed"
          selector={TOKEN_ALLOWLIST_SELECTOR}
          plateVariant="allowlist"
          plateSrc="/plates/plate-03-allowlist.webp"
          hasPlateFile={plateAvailability.allowlist}
          plateAlt="Five monolithic brutalist concrete pylons inscribed NVDA, TSLA, MSTR, SPY, and AAPL"
          captionNumber="03"
          captionText="Five verified Robinhood Chain 4663 stock contracts pinned by exact address"
          paragraphs={[
            "Open DEX pools contain unlisted memecoins and spoofed tickers designed to hijack naive agent routers. HardstopVault enforces an on-chain allowlist pinned to verified NVDA, TSLA, MSTR, SPY, and AAPL contracts.",
            "Every compliant swap settles directly through the factory-verified Uniswap V3 pool with zero external SwapRouter dependency, sending purchased stock tokens straight to the owner's wallet.",
          ]}
          presetId={AI_TEST_SCENARIOS[2].prompt}
          surface="light"
          onTriggerPreset={handleDossierTestRule}
        />

        {/* Complete 11-Check On-Chain Ledger */}
        <GateLedgerSection activePolicy={activePolicy} />

        {/* 05 — Live Contract & Agent MCP Integration */}
        <PolicyBuilderSection />
      </main>

      <ArchitecturalFooter />
    </div>
  );
}
