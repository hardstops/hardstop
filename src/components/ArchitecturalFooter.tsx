import React from "react";
import { ArrowUpRight } from "lucide-react";
import { ArchitecturalGrid } from "@/components/ArchitecturalGrid";
import { BrandMark } from "@/components/BrandMark";
import {
  BLOCKSCOUT_URL,
  formatTokenAddressShort,
  HARDSTOP_VAULT_ADDRESS,
} from "@/lib/contracts/hardstopVault";

export function ArchitecturalFooter() {
  return (
    <footer className="relative w-full border-t border-[var(--rule-light)] bg-[var(--bg-concrete)] text-[var(--ink-concrete)]">
      <ArchitecturalGrid tone="concrete" />

      <div className="relative z-20 w-full px-4 py-8 md:px-5 lg:px-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-center font-mono text-[11px] uppercase tracking-[0.08em]">
          <div className="flex items-center gap-2.5">
            <BrandMark size={18} variant="concrete" />
            <span className="font-bold text-[var(--ink-concrete)]">
              HARDSTOP VAULT
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 md:justify-center text-[var(--ink-concrete-muted)]">
            <span>ROBINHOOD CHAIN · 4663</span>
            <span>·</span>
            <a
              href={`${BLOCKSCOUT_URL}/address/${HARDSTOP_VAULT_ADDRESS}`}
              target="_blank"
              rel="noopener noreferrer"
              data-cursor="↗"
              className="inline-flex items-center gap-1 text-[var(--ink-concrete)] hover:text-[var(--signal-red)] transition-colors"
            >
              <span>VAULT {formatTokenAddressShort(HARDSTOP_VAULT_ADDRESS)}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <span>·</span>
            <a
              href="https://x.com/hardstopfun"
              target="_blank"
              rel="noopener noreferrer"
              data-cursor="↗"
              className="inline-flex items-center gap-1 text-[var(--ink-concrete)] hover:text-[var(--signal-red)] transition-colors"
            >
              <span>X @HARDSTOPFUN</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <span>·</span>
            <a
              href="https://github.com/hardstops/hardstop"
              target="_blank"
              rel="noopener noreferrer"
              data-cursor="↗"
              className="inline-flex items-center gap-1 text-[var(--ink-concrete)] hover:text-[var(--signal-red)] transition-colors"
            >
              <span>GITHUB</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="md:text-right text-[var(--ink-concrete-muted)]">
            NON-CUSTODIAL · 100% INSTANT OWNER EXIT
          </div>
        </div>
      </div>
    </footer>
  );
}
