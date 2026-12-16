"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { formatEther, formatUnits } from "viem";
import { Check, Copy, Wallet } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { formatTokenAddressShort } from "@/lib/contracts/hardstopVault";
import { useWallet } from "@/lib/wallet/provider";

interface MinimalChromeProps {
  blockNumber: number | null;
  telemetryError: string | null;
  indexOpen: boolean;
  onToggleIndex: () => void;
  variant?: "monograph" | "bunker";
}

function XIcon({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function GitHubIcon({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

const TOKEN_CA = (process.env.NEXT_PUBLIC_TOKEN_CA ?? "").trim();

export function MinimalChrome({
  blockNumber,
  telemetryError,
  indexOpen,
  onToggleIndex,
  variant = "monograph",
}: MinimalChromeProps) {
  const [displayBlock, setDisplayBlock] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState<boolean>(false);
  const [copiedCa, setCopiedCa] = useState<boolean>(false);
  const counterRef = useRef<{ val: number }>({ val: 0 });

  const {
    address,
    isConnected,
    isWrongChain,
    userVault,
    openConnectModal,
    switchToRobinhoodChain,
  } = useWallet();

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 80);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (blockNumber === null) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (counterRef.current.val === 0 || reduced) {
      counterRef.current.val = blockNumber;
      const frame = requestAnimationFrame(() => setDisplayBlock(blockNumber));
      return () => cancelAnimationFrame(frame);
    }

    const tween = gsap.to(counterRef.current, {
      val: blockNumber,
      duration: 0.65,
      ease: "power3.out",
      onUpdate: () => {
        setDisplayBlock(Math.round(counterRef.current.val));
      },
    });

    return () => {
      tween.kill();
    };
  }, [blockNumber]);

  const handleCopyCa = () => {
    if (!TOKEN_CA) return;
    navigator.clipboard.writeText(TOKEN_CA);
    setCopiedCa(true);
    setTimeout(() => setCopiedCa(false), 1600);
  };

  const isBunker = variant === "bunker";

  const surfaceClass = isBunker
    ? "border-b border-[var(--rule-dark)] bg-[var(--bg-bunker)]/92 text-[var(--ink-bunker)] backdrop-blur-[6px]"
    : scrolled
      ? "border-b border-[var(--rule-light)] bg-[var(--bg-concrete)]/88 text-[var(--ink-concrete)] backdrop-blur-[6px]"
      : "border-b border-transparent bg-transparent text-[var(--ink-concrete)]";

  const hairlineBtnClass = isBunker
    ? "border-[var(--rule-dark)] bg-[var(--bg-bunker-elevated)] text-[var(--ink-bunker)] hover:border-[var(--ink-bunker)]"
    : "border-[var(--rule-light)] bg-[var(--bg-concrete)]/45 text-[var(--ink-concrete)] hover:border-[var(--ink-concrete)]";

  const vaultBalLabel = (() => {
    if (!userVault) return null;
    const usdgNum = Number(formatUnits(userVault.usdgBalanceRaw, 6));
    const ethNum = Number(formatEther(userVault.ethBalanceWei));
    if (usdgNum > 0) return `$${usdgNum.toFixed(0)} USDG`;
    if (ethNum > 0) return `${ethNum.toFixed(4)} ETH`;
    return "0 VAULT";
  })();

  return (
    <header
      className={`fixed left-0 right-0 top-0 z-40 transition-colors duration-200 ${surfaceClass}`}
    >
      <div className="flex h-12 w-full items-center justify-between gap-2 px-4 md:px-5 lg:px-6">
        {/* Top-left micro-brand + live 4663 odometer */}
        <div className="flex items-center gap-2 min-w-0 font-mono text-[11px] tracking-[0.06em]">
          <Link
            href="/"
            className="flex items-center gap-2 shrink-0 hover:opacity-80 transition-opacity"
            aria-label="Hardstop home"
          >
            <BrandMark size={18} />
            <span className="font-semibold">HARDSTOP</span>
          </Link>
          <span className="hidden sm:inline opacity-40">·</span>
          {telemetryError ? (
            <span className="hidden sm:inline text-[var(--signal-red)] font-semibold">
              4663 RPC 503
            </span>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 bg-[var(--signal-emerald)]" />
              <span className="opacity-65">4663</span>
              <span className="font-semibold">
                {displayBlock !== null
                  ? `#${displayBlock.toLocaleString("en-US")}`
                  : "#SYNC"}
              </span>
            </span>
          )}
        </div>

        {/* Top-right triggers: X, GitHub, CA slot, /terminal, Connect Wallet, Index */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 font-mono text-[11px] shrink-0">
          {/* 1. X link */}
          <a
            href="https://x.com/hardstopfun"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Hardstop on X (@hardstopfun)"
            data-cursor="↗"
            className={`inline-flex items-center gap-1.5 border px-2 py-1 transition-colors ${hairlineBtnClass}`}
          >
            <XIcon className="h-3 w-3 shrink-0" />
            <span className="hidden lg:inline">@hardstopfun</span>
          </a>

          {/* 2. GitHub link */}
          <a
            href="https://github.com/hardstops/hardstop"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Hardstop on GitHub (hardstops/hardstop)"
            data-cursor="↗"
            className={`inline-flex items-center gap-1.5 border px-2 py-1 transition-colors ${hairlineBtnClass}`}
          >
            <GitHubIcon className="h-3 w-3 shrink-0" />
            <span className="hidden lg:inline">GitHub</span>
          </a>

          {/* 2. Copyable CA pill right beside X */}
          {TOKEN_CA ? (
            <button
              type="button"
              onClick={handleCopyCa}
              title={`Copy token contract address: ${TOKEN_CA}`}
              className={`hidden md:inline-flex items-center gap-1.5 border px-2 py-1 cursor-pointer transition-colors ${hairlineBtnClass}`}
            >
              <span className="opacity-65">CA:</span>
              <span className="font-semibold">
                {formatTokenAddressShort(TOKEN_CA)}
              </span>
              {copiedCa ? (
                <span className="inline-flex items-center gap-0.5 text-[var(--signal-emerald)] font-semibold">
                  <Check className="h-3 w-3" />
                  COPIED
                </span>
              ) : (
                <Copy className="h-3 w-3 opacity-70" />
              )}
            </button>
          ) : (
            <span
              className={`hidden md:inline-flex items-center gap-1.5 border px-2 py-1 tracking-[0.05em] ${
                isBunker
                  ? "border-[var(--rule-dark)] bg-[var(--bg-bunker-elevated)]/60 text-[var(--ink-bunker-muted)]"
                  : "border-[var(--rule-light)] bg-[var(--bg-concrete)]/35 text-[var(--ink-concrete-muted)]"
              }`}
            >
              CA: COMING SOON
            </span>
          )}

          {/* 3. /terminal link */}
          {isBunker ? (
            <Link
              href="/"
              data-cursor="←"
              className="hidden sm:inline-flex items-center gap-1 text-[var(--ink-bunker-muted)] hover:text-[var(--ink-bunker)] transition-colors px-1"
            >
              ← MONOGRAPH
            </Link>
          ) : (
            <Link
              href="/terminal"
              data-cursor="↗"
              className="hidden sm:inline-flex items-center gap-1 text-[var(--ink-concrete-muted)] hover:text-[var(--ink-concrete)] transition-colors px-1"
            >
              /terminal ↗
            </Link>
          )}

          {/* 4. Connect Wallet / Connected Status */}
          {isConnected && address ? (
            <div className="flex items-center gap-1.5">
              {isWrongChain && (
                <button
                  type="button"
                  onClick={() => void switchToRobinhoodChain()}
                  className="inline-flex items-center gap-1 border border-[var(--signal-amber)] bg-[var(--signal-amber)] px-2 py-1 font-semibold text-[#141517] cursor-pointer hover:opacity-90"
                >
                  Switch to 4663
                </button>
              )}
              <button
                type="button"
                onClick={openConnectModal}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1 cursor-pointer transition-colors ${hairlineBtnClass}`}
              >
                <span
                  className={`h-1.5 w-1.5 ${
                    isWrongChain
                      ? "bg-[var(--signal-amber)]"
                      : "bg-[var(--signal-emerald)]"
                  }`}
                />
                <span className="font-semibold">
                  {formatTokenAddressShort(address)}
                </span>
                {vaultBalLabel && (
                  <span className="hidden xl:inline opacity-65 border-l border-current/20 pl-1.5">
                    {vaultBalLabel}
                  </span>
                )}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openConnectModal}
              data-cursor="WALLET"
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-semibold uppercase tracking-[0.06em] cursor-pointer transition-colors ${
                isBunker
                  ? "border-[var(--ink-bunker)] bg-[var(--ink-bunker)] text-[#141517] hover:bg-[var(--signal-red)] hover:border-[var(--signal-red)] hover:text-[#F4F4F5]"
                  : "border-[var(--ink-concrete)] bg-[var(--ink-concrete)] text-[#F4F4F5] hover:bg-[var(--signal-red)] hover:border-[var(--signal-red)]"
              }`}
            >
              <Wallet className="h-3 w-3 shrink-0" />
              <span className="hidden xs:inline sm:inline">Connect Wallet</span>
              <span className="sm:hidden">Wallet</span>
            </button>
          )}

          {/* 5. Index Drawer trigger */}
          <button
            type="button"
            onClick={onToggleIndex}
            aria-expanded={indexOpen}
            aria-label={indexOpen ? "Close index" : "Open index"}
            data-cursor="↘"
            className="inline-flex items-center gap-1.5 font-sans text-[15px] font-semibold tracking-[-0.01em] text-[var(--signal-red)] hover:opacity-75 cursor-pointer transition-opacity pl-1"
          >
            <span>Index</span>
            <span
              aria-hidden="true"
              className={`inline-block transition-transform duration-200 ${
                indexOpen ? "rotate-180" : "rotate-0"
              }`}
            >
              ↘
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
