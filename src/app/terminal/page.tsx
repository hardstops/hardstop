import type { Metadata } from "next";
import React from "react";
import { TerminalWorkspace } from "@/components/TerminalWorkspace";

export const metadata: Metadata = {
  title: "Bunker Terminal — Hardstop Vault (Robinhood Chain 4663)",
  description:
    "Full-bleed live HardstopVault console, AI stock trader jailbreak desk, and Robinhood Chain (4663) tokenized equity telemetry.",
};

export default function TerminalPage() {
  return <TerminalWorkspace />;
}
