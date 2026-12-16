"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import { ArchitecturalGrid } from "@/components/ArchitecturalGrid";
import {
  BLOCKSCOUT_URL,
  formatTokenAddressShort,
  HARDSTOP_RULE_CATALOG,
  HARDSTOP_VAULT_ADDRESS,
  type HardstopRuleSpec,
  type SerializedOnChainPolicy,
} from "@/lib/contracts/hardstopVault";

interface GateLedgerSectionProps {
  activePolicy: SerializedOnChainPolicy;
}

const FAMILIES: HardstopRuleSpec["family"][] = [
  "Access & Kill Switch",
  "Market & Pool",
  "Trade & Slippage",
  "Daily Limits & Custody",
];

function formatLiveCap(step: number, policy: SerializedOnChainPolicy): string {
  switch (step) {
    case 1:
      return policy.configured ? "Active policy" : "Not set";
    case 2:
      return policy.agentOperator ===
        "0x0000000000000000000000000000000000000000"
        ? "Owner only"
        : `Owner + ${formatTokenAddressShort(policy.agentOperator)}`;
    case 3:
      return policy.killSwitchActive ? "TRIPPED (LOCKED)" : "Unlocked";
    case 4:
      return `${policy.allowedTokens.length} verified stocks`;
    case 5:
      return `${policy.maxLeverageX}x spot only`;
    case 6:
      return "V3 factory pool";
    case 7:
      return `<= $${policy.maxTradeUsd.toLocaleString("en-US")}`;
    case 8:
      return `<= $${policy.maxDailySpendUsd.toLocaleString("en-US")} / 24h`;
    case 9:
      return `<= ${policy.maxDailyLossPct}% daily loss`;
    case 10:
      return `<= ${policy.maxSlippagePct}% slippage`;
    case 11:
      return "Isolated ledger";
    default:
      return "Enforced";
  }
}

export function GateLedgerSection({ activePolicy }: GateLedgerSectionProps) {
  return (
    <section
      id="gate-ledger"
      className="relative w-full border-t border-[var(--rule-light)] bg-[var(--bg-concrete)] text-[var(--ink-concrete)]"
    >
      <ArchitecturalGrid tone="concrete" />

      <div className="relative z-20 w-full px-4 py-12 md:px-5 md:py-16 lg:px-6">
        <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
          <div className="md:col-span-6 md:pr-6">
            <div className="mb-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--signal-red)]">
              COMPLETE ON-CHAIN LEDGER · 11 SEQUENTIAL CHECKS
            </div>
            <h2 className="font-display text-[24px] sm:text-[32px] font-extrabold uppercase tracking-[-0.03em] leading-[1.04]">
              HardstopVault.validateSwap Order
            </h2>
          </div>

          <div className="md:col-span-6 md:pl-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14.5px] leading-[1.45] text-[var(--ink-concrete-muted)] max-w-md">
              Executed atomically on-chain in{" "}
              <code className="font-mono text-[12px] text-[var(--ink-concrete)]">
                HardstopVault.sol
              </code>{" "}
              before any Uniswap V3 pool swap settles.
            </p>
            <a
              href={`${BLOCKSCOUT_URL}/address/${HARDSTOP_VAULT_ADDRESS}`}
              target="_blank"
              rel="noopener noreferrer"
              data-cursor="↗"
              className="inline-flex items-center gap-1.5 border border-[var(--ink-concrete)] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-concrete)] hover:bg-[var(--ink-concrete)] hover:text-[#F4F4F5] transition-colors"
            >
              <span>Blockscout {formatTokenAddressShort(HARDSTOP_VAULT_ADDRESS)}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <div className="border border-[var(--rule-light)] bg-[var(--bg-concrete-light)] overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--rule-light)] bg-[var(--bg-concrete)] font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--ink-concrete-muted)]">
                <th className="py-2.5 pl-4 pr-3 font-semibold w-[88px]">Check</th>
                <th className="py-2.5 px-3 font-semibold">Invariant</th>
                <th className="py-2.5 px-3 font-semibold">Solidity Custom Error</th>
                <th className="py-2.5 pl-3 pr-4 font-semibold text-right w-[190px]">
                  Active On-Chain Cap
                </th>
              </tr>
            </thead>
            <tbody>
              {FAMILIES.map((family) => {
                const items = HARDSTOP_RULE_CATALOG.filter(
                  (r) => r.family === family
                );
                return (
                  <React.Fragment key={family}>
                    <tr className="border-y border-[var(--rule-light)] bg-[var(--bg-concrete)]/70">
                      <td
                        colSpan={4}
                        className="py-1.5 px-4 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--ink-concrete-muted)]"
                      >
                        {family}
                      </td>
                    </tr>
                    {items.map((rule) => (
                      <tr
                        key={rule.code}
                        className="border-b border-[var(--rule-light)] last:border-b-0 hover:bg-[var(--bg-concrete)]/60 transition-colors"
                      >
                        <td className="py-2.5 pl-4 pr-3 font-mono text-[11.5px] font-bold text-[var(--signal-red)] whitespace-nowrap">
                          {rule.code}
                        </td>
                        <td className="py-2.5 px-3 text-[13.5px] font-semibold text-[var(--ink-concrete)]">
                          {rule.invariant}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-concrete-muted)] break-all">
                          {rule.errorSignature}{" "}
                          <span className="opacity-65">({rule.selector})</span>
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right font-mono text-[11.5px] font-semibold text-[var(--ink-concrete)] whitespace-nowrap">
                          {formatLiveCap(rule.step, activePolicy)}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
