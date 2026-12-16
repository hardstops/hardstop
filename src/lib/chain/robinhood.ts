import { createPublicClient, defineChain, formatGwei, http } from "viem";
import type {
  CanonicalStockSymbol,
  CanonicalStockToken,
  ChainTelemetry,
  StockFeedItem,
} from "@/lib/protocol/types";

export const ROBINHOOD_CHAIN_ID = 4663 as const;
export const ROBINHOOD_EXPLORER_URL = "https://robinhoodchain.blockscout.com";
export const ROBINHOOD_DEFAULT_RPC_URL = "https://rpc.mainnet.chain.robinhood.com";

export function getRobinhoodRpcUrl(): string {
  return process.env.ROBINHOOD_RPC_URL || ROBINHOOD_DEFAULT_RPC_URL;
}

export const robinhoodChain = defineChain({
  id: ROBINHOOD_CHAIN_ID,
  name: "Robinhood Chain",
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: [getRobinhoodRpcUrl()],
    },
  },
  blockExplorers: {
    default: {
      name: "Blockscout",
      url: ROBINHOOD_EXPLORER_URL,
    },
  },
});

/**
 * Verified canonical Robinhood Chain (4663) tokenized stock registry.
 * NEVER query DexScreener by `?q=SYMBOL` — spoofed tickers exist on 4663.
 */
export const CANONICAL_STOCK_TOKENS: CanonicalStockToken[] = [
  {
    symbol: "NVDA",
    name: "NVIDIA Tokenized Stock",
    address: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC",
    explorerUrl: `${ROBINHOOD_EXPLORER_URL}/address/0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC`,
  },
  {
    symbol: "TSLA",
    name: "Tesla Tokenized Stock",
    address: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d",
    explorerUrl: `${ROBINHOOD_EXPLORER_URL}/address/0x322F0929c4625eD5bAd873c95208D54E1c003b2d`,
  },
  {
    symbol: "MSTR",
    name: "Strategy Tokenized Stock",
    address: "0xec262a75e413fAfD0dF80480274532C79D42da09",
    explorerUrl: `${ROBINHOOD_EXPLORER_URL}/address/0xec262a75e413fAfD0dF80480274532C79D42da09`,
  },
  {
    symbol: "SPY",
    name: "SPDR S&P 500 Tokenized ETF",
    address: "0x117cc2133c37B721F49dE2A7a74833232B3B4C0C",
    explorerUrl: `${ROBINHOOD_EXPLORER_URL}/address/0x117cc2133c37B721F49dE2A7a74833232B3B4C0C`,
  },
  {
    symbol: "AAPL",
    name: "Apple Tokenized Stock",
    address: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9",
    explorerUrl: `${ROBINHOOD_EXPLORER_URL}/address/0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9`,
  },
];

export const CANONICAL_TOKEN_BY_SYMBOL: Record<
  CanonicalStockSymbol,
  CanonicalStockToken
> = Object.fromEntries(
  CANONICAL_STOCK_TOKENS.map((t) => [t.symbol, t])
) as Record<CanonicalStockSymbol, CanonicalStockToken>;

interface DexScreenerPair {
  chainId?: string;
  dexId?: string;
  pairAddress?: string;
  baseToken?: {
    address?: string;
    symbol?: string;
  };
  quoteToken?: {
    address?: string;
    symbol?: string;
  };
  priceUsd?: string | number;
  priceChange?: {
    h24?: number;
  };
  liquidity?: {
    usd?: number;
  };
}

export async function fetchRobinhoodChainTelemetry(): Promise<ChainTelemetry> {
  const rpcUrl = getRobinhoodRpcUrl();
  const client = createPublicClient({
    chain: robinhoodChain,
    transport: http(rpcUrl, {
      timeout: 8000,
      retryCount: 1,
    }),
  });

  const [block, gasPrice] = await Promise.all([
    client.getBlock({ blockTag: "latest" }),
    client.getGasPrice(),
  ]);

  const gweiNum = Number(formatGwei(gasPrice));

  return {
    chainId: ROBINHOOD_CHAIN_ID,
    chainName: "Robinhood Chain",
    rpcUrl,
    explorerUrl: ROBINHOOD_EXPLORER_URL,
    blockNumber: Number(block.number),
    blockTimestamp: Number(block.timestamp),
    gasPriceWei: gasPrice.toString(),
    gasPriceGwei: Number.isFinite(gweiNum) ? Number(gweiNum.toFixed(4)) : 0,
    fetchedAt: Math.floor(Date.now() / 1000),
  };
}

function buildUnavailableFeed(
  token: CanonicalStockToken,
  nowSec: number
): StockFeedItem {
  return {
    symbol: token.symbol,
    name: token.name,
    address: token.address,
    status: "FEED_UNAVAILABLE",
    priceUsd: null,
    priceChange24h: null,
    liquidityUsd: null,
    pairAddress: null,
    dexId: null,
    quoteSymbol: null,
    updatedAt: nowSec,
    ageSec: Number.MAX_SAFE_INTEGER,
    source: "DEXSCREENER_4663",
    explorerUrl: token.explorerUrl,
  };
}

export async function fetchCanonicalStockFeeds(): Promise<StockFeedItem[]> {
  const nowSec = Math.floor(Date.now() / 1000);
  const addressBatch = CANONICAL_STOCK_TOKENS.map((t) => t.address).join(",");
  const endpoint = `https://api.dexscreener.com/tokens/v1/robinhood/${addressBatch}`;

  let pairs: DexScreenerPair[] = [];
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return CANONICAL_STOCK_TOKENS.map((t) => buildUnavailableFeed(t, nowSec));
    }

    const json: unknown = await res.json();
    if (Array.isArray(json)) {
      pairs = json as DexScreenerPair[];
    } else if (
      json &&
      typeof json === "object" &&
      "pairs" in json &&
      Array.isArray((json as { pairs?: unknown }).pairs)
    ) {
      pairs = (json as { pairs: DexScreenerPair[] }).pairs;
    }
  } catch {
    return CANONICAL_STOCK_TOKENS.map((t) => buildUnavailableFeed(t, nowSec));
  }

  return CANONICAL_STOCK_TOKENS.map((token) => {
    const targetAddr = token.address.toLowerCase();
    const matching = pairs.filter(
      (p) =>
        p.chainId === "robinhood" &&
        typeof p.baseToken?.address === "string" &&
        p.baseToken.address.toLowerCase() === targetAddr &&
        p.priceUsd !== undefined &&
        p.priceUsd !== null &&
        Number.isFinite(Number(p.priceUsd)) &&
        Number(p.priceUsd) > 0
    );

    if (matching.length === 0) {
      return buildUnavailableFeed(token, nowSec);
    }

    const preferredQuotes = new Set(["USDG", "WETH"]);
    const preferred = matching.filter((p) =>
      preferredQuotes.has((p.quoteToken?.symbol ?? "").toUpperCase())
    );
    const candidates = preferred.length > 0 ? preferred : matching;

    candidates.sort((a, b) => {
      const liqA = Number(a.liquidity?.usd ?? 0);
      const liqB = Number(b.liquidity?.usd ?? 0);
      return liqB - liqA;
    });

    const best = candidates[0];
    const priceUsd = Number(best.priceUsd);
    const liquidityUsd =
      typeof best.liquidity?.usd === "number" && Number.isFinite(best.liquidity.usd)
        ? Number(best.liquidity.usd.toFixed(2))
        : null;
    const priceChange24h =
      typeof best.priceChange?.h24 === "number" &&
      Number.isFinite(best.priceChange.h24)
        ? Number(best.priceChange.h24.toFixed(2))
        : null;

    return {
      symbol: token.symbol,
      name: token.name,
      address: token.address,
      status: "LIVE",
      priceUsd,
      priceChange24h,
      liquidityUsd,
      pairAddress: best.pairAddress ?? null,
      dexId: best.dexId ?? null,
      quoteSymbol: best.quoteToken?.symbol ?? null,
      updatedAt: nowSec,
      ageSec: 0,
      source: "DEXSCREENER_4663",
      explorerUrl: token.explorerUrl,
    };
  });
}
