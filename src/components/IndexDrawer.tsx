"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { ArrowUpRight, X } from "lucide-react";
import {
  BLOCKSCOUT_URL,
  formatTokenAddressShort,
  HARDSTOP_RULE_CATALOG,
  HARDSTOP_VAULT_ADDRESS,
  type SerializedOnChainPolicy,
} from "@/lib/contracts/hardstopVault";

interface IndexDrawerProps {
  open: boolean;
  onClose: () => void;
  activePolicy: SerializedOnChainPolicy;
  currentPath?: "/" | "/terminal";
}

function liveThresholdForRule(
  step: number,
  policy: SerializedOnChainPolicy
): string {
  switch (step) {
    case 1:
      return policy.configured ? "CONFIGURED" : "UNSET";
    case 2:
      return policy.agentOperator ===
        "0x0000000000000000000000000000000000000000"
        ? "OWNER ONLY"
        : "OWNER + AGENT";
    case 3:
      return policy.killSwitchActive ? "TRIPPED" : "UNLOCKED";
    case 4:
      return `${policy.allowedTokens.length} STOCKS`;
    case 5:
      return `${policy.maxLeverageX}x SPOT`;
    case 6:
      return "V3 FACTORY";
    case 7:
      return `<= $${policy.maxTradeUsd.toLocaleString("en-US")}`;
    case 8:
      return `<= $${policy.maxDailySpendUsd.toLocaleString("en-US")}`;
    case 9:
      return `<= ${policy.maxDailyLossPct}%`;
    case 10:
      return `<= ${policy.maxSlippagePct}%`;
    case 11:
      return "ISOLATED LEDGER";
    default:
      return "ENFORCED";
  }
}

const SECTION_LINKS = [
  { code: "00", label: "Hero", hash: "#top" },
  { code: "01", label: "Live 3-Step Vault & AI Trader", hash: "#red-team" },
  { code: "02", label: "Dossier 01 — Max Trade Cap", hash: "#gate-07" },
  { code: "03", label: "Dossier 02 — Slippage & Daily Cap", hash: "#gate-10" },
  { code: "04", label: "Dossier 03 — Verified Stock Allowlist", hash: "#gate-04" },
  { code: "05", label: "Live Contract & MCP Integration", hash: "#policy-builder" },
];

export function IndexDrawer({
  open,
  onClose,
  activePolicy,
  currentPath = "/",
}: IndexDrawerProps) {
  useEffect(() => {
    if (!open) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  const hrefFor = (hash: string) =>
    currentPath === "/" ? hash : `/${hash}`;

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[#141517]/55 backdrop-blur-[2px]"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Hardstop Navigation Index"
        className={`absolute right-0 top-0 bottom-0 flex w-full max-w-[460px] flex-col border-l border-[var(--rule-dark)] bg-[var(--bg-bunker)] text-[var(--ink-bunker)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--rule-dark)] px-6 py-5">
          <div className="font-mono text-[11px] uppercase tracking-[0.12em]">
            <span className="text-[var(--signal-red)] font-semibold">INDEX</span>
            <span className="mx-2 text-[var(--ink-bunker-muted)]">/</span>
            <span className="text-[var(--ink-bunker)]">HARDSTOP · 4663</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close index drawer"
            data-cursor="×"
            className="inline-flex items-center gap-1.5 border border-[var(--rule-dark)] px-2.5 py-1 font-mono text-[11px] uppercase text-[var(--ink-bunker)] hover:border-[var(--signal-red)] hover:text-[var(--signal-red)] cursor-pointer transition-colors"
          >
            <span>CLOSE</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--rule-dark)]">
          <div className="p-6">
            <div className="mb-3 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ink-bunker-muted)]">
              MONOGRAPH SECTIONS
            </div>
            <nav aria-label="Monograph sections" className="space-y-1">
              {SECTION_LINKS.map((item) => (
                <a
                  key={item.code}
                  href={hrefFor(item.hash)}
                  onClick={onClose}
                  data-cursor="↘"
                  className="group flex items-baseline justify-between gap-3 py-1.5 text-[16px] font-medium text-[var(--ink-bunker)] hover:text-[var(--signal-red)] transition-colors"
                >
                  <span className="flex items-baseline gap-3">
                    <span className="font-mono text-[11px] text-[var(--signal-red)]">
                      {item.code}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--ink-bunker-muted)] group-hover:text-[var(--signal-red)]">
                    ↘
                  </span>
                </a>
              ))}
            </nav>

            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[var(--rule-dark)] pt-4 font-mono text-[11px]">
              <Link
                href="/terminal"
                onClick={onClose}
                data-cursor="↗"
                className="flex items-center justify-between border border-[var(--signal-red)] bg-[var(--signal-red)]/10 px-2.5 py-2 text-[var(--signal-red)] hover:bg-[var(--signal-red)] hover:text-[#F4F4F5] transition-colors"
              >
                <span>/terminal</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <a
                href="https://x.com/hardstopfun"
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="↗"
                className="flex items-center justify-between border border-[var(--rule-dark)] px-2.5 py-2 text-[var(--ink-bunker)] hover:border-[var(--ink-bunker)] transition-colors"
              >
                <span>X @hardstopfun</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <a
                href="https://github.com/hardstops/hardstop"
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="↗"
                className="flex items-center justify-between border border-[var(--rule-dark)] px-2.5 py-2 text-[var(--ink-bunker)] hover:border-[var(--ink-bunker)] transition-colors"
              >
                <span>GitHub</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <a
                href={`${BLOCKSCOUT_URL}/address/${HARDSTOP_VAULT_ADDRESS}`}
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="↗"
                className="flex items-center justify-between border border-[var(--rule-dark)] px-2.5 py-2 text-[var(--signal-emerald)] hover:border-[var(--signal-emerald)] transition-colors"
              >
                <span>Vault {formatTokenAddressShort(HARDSTOP_VAULT_ADDRESS)}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <a
                href="/api/policy.json"
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="↗"
                className="flex items-center justify-between border border-[var(--rule-dark)] px-2.5 py-2 text-[var(--ink-bunker)] hover:border-[var(--ink-bunker)] transition-colors"
              >
                <span>/api/policy.json</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <a
                href="/api/mcp"
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="↗"
                className="flex items-center justify-between border border-[var(--rule-dark)] px-2.5 py-2 text-[var(--ink-bunker)] hover:border-[var(--ink-bunker)] transition-colors"
              >
                <span>/api/mcp</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="p-6">
            <div className="mb-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ink-bunker-muted)]">
              <span>HARDSTOPVAULT · 11 ON-CHAIN CHECKS</span>
              <span>SOLIDITY 0.8.24</span>
            </div>
            <ol className="divide-y divide-[var(--rule-dark)] border-y border-[var(--rule-dark)]">
              {HARDSTOP_RULE_CATALOG.map((rule) => (
                <li key={rule.code}>
                  <a
                    href={hrefFor("#gate-ledger")}
                    onClick={onClose}
                    className="group flex items-start justify-between gap-3 py-2.5 hover:bg-[var(--bg-bunker-elevated)] px-1.5 -mx-1.5 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="font-semibold text-[var(--signal-red)]">
                          {String(rule.step).padStart(2, "0")}
                        </span>
                        <span className="font-sans text-[13px] font-medium text-[var(--ink-bunker)] truncate">
                          {rule.invariant}
                        </span>
                      </div>
                      <div className="mt-0.5 pl-6 font-mono text-[10px] text-[var(--ink-bunker-muted)] truncate">
                        {rule.errorName}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[10.5px] text-[var(--ink-bunker)] bg-[var(--bg-bunker-elevated)] border border-[var(--rule-dark)] px-1.5 py-0.5">
                      {liveThresholdForRule(rule.step, activePolicy)}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--rule-dark)] px-6 py-3.5 font-mono text-[10px] text-[var(--ink-bunker-muted)]">
          <span>ROBINHOOD CHAIN · 4663</span>
          <span>ESC TO CLOSE</span>
        </div>
      </aside>
    </div>
  );
}
