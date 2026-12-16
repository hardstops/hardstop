export type CanonicalStockSymbol = "NVDA" | "TSLA" | "MSTR" | "SPY" | "AAPL";

export type MarketSessionState =
  | "REGULAR_OPEN"
  | "EXTENDED_HOURS"
  | "SESSION_LOCKED";

export interface CanonicalStockToken {
  symbol: CanonicalStockSymbol;
  name: string;
  address: `0x${string}`;
  explorerUrl: string;
}

export interface StockFeedItem {
  symbol: CanonicalStockSymbol;
  name: string;
  address: `0x${string}`;
  status: "LIVE" | "FEED_UNAVAILABLE";
  priceUsd: number | null;
  priceChange24h: number | null;
  liquidityUsd: number | null;
  pairAddress: string | null;
  dexId: string | null;
  quoteSymbol: string | null;
  updatedAt: number;
  ageSec: number;
  source: "DEXSCREENER_4663";
  explorerUrl: string;
}

export interface SessionClockSnapshot {
  state: MarketSessionState;
  etTimeFormatted: string;
  etDateFormatted: string;
  nextBellLabel: string;
  nextUnlockTimestamp: number;
  nextOpenTimestamp: number;
  countdownSec: number;
  countdownFormatted: string;
  timestampMs: number;
}

export interface ChainTelemetry {
  chainId: 4663;
  chainName: "Robinhood Chain";
  rpcUrl: string;
  explorerUrl: string;
  blockNumber: number;
  blockTimestamp: number;
  gasPriceWei: string;
  gasPriceGwei: number;
  fetchedAt: number;
}

export interface LiveTelemetry {
  chain: ChainTelemetry;
  session: SessionClockSnapshot;
  stocks: StockFeedItem[];
}
