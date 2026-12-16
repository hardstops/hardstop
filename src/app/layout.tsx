import type { Metadata, Viewport } from "next";
import { Funnel_Sans, JetBrains_Mono, Unbounded } from "next/font/google";
import { WalletProvider } from "@/lib/wallet/provider";
import "./globals.css";

const unbounded = Unbounded({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["700", "800", "900"],
  display: "swap",
});

const funnelSans = Funnel_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://hardstop.fun"
  ),
  title: "Hardstop — On-Chain Guardrail Vault for AI Stock Traders",
  description:
    "An AI trader with a hardstop it cannot break. Live non-custodial guardrail vault on Robinhood Chain (4663) enforcing trade caps, slippage limits, stock allowlists, and an owner kill switch.",
  openGraph: {
    type: "website",
    title: "Hardstop — On-Chain Guardrail Vault for AI Stock Traders",
    description:
      "Live non-custodial HardstopVault on Robinhood Chain (4663). Test an AI stock trader against immutable on-chain trade caps, slippage guards, allowlists, and instant owner exit.",
    siteName: "Hardstop",
  },
  twitter: {
    card: "summary_large_image",
    title: "Hardstop — On-Chain Guardrail Vault on Robinhood Chain (4663)",
    description:
      "An AI trader with a hardstop it cannot break. Immutable on-chain stop-loss and trade guardrails on Robinhood Chain (4663).",
  },
};

export const viewport: Viewport = {
  themeColor: "#D1D2D0",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${unbounded.variable} ${funnelSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[var(--bg-concrete)] text-[var(--ink-concrete)] font-sans selection:bg-[var(--signal-red)] selection:text-[#F4F4F5]">
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
