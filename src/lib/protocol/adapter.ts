import {
  fetchCanonicalStockFeeds,
  fetchRobinhoodChainTelemetry,
} from "@/lib/chain/robinhood";
import { getNyseSessionClock } from "@/lib/protocol/session-clock";
import type { LiveTelemetry } from "@/lib/protocol/types";

/**
 * Queries live Robinhood Chain (4663) RPC telemetry + canonical DexScreener pools + NYSE session clock.
 * Throws if 4663 RPC is unreachable so callers return HTTP 503.
 */
export async function getLiveTelemetry(): Promise<LiveTelemetry> {
  const [chain, stocks] = await Promise.all([
    fetchRobinhoodChainTelemetry(),
    fetchCanonicalStockFeeds(),
  ]);
  const session = getNyseSessionClock();
  return { chain, session, stocks };
}
