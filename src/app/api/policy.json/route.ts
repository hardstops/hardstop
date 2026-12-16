import { NextResponse } from "next/server";
import { formatEther, formatUnits } from "viem";
import {
  BLOCKSCOUT_URL,
  HARDSTOP_DEMO_OWNER,
  HARDSTOP_RULE_CATALOG,
  HARDSTOP_VAULT_ADDRESS,
  ROBINHOOD_CHAIN_ID,
  USDG_ADDRESS,
  V3_FACTORY_ADDRESS,
  VERIFIED_STOCK_TOKENS,
  WETH_ADDRESS,
} from "@/lib/contracts/hardstopVault";
import { readLiveVaultOverview } from "@/lib/contracts/onchainEvaluator";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ownerParam = searchParams.get("owner");

  try {
    const live = await readLiveVaultOverview(ownerParam);

    return NextResponse.json(
      {
        protocol: "Hardstop",
        chainId: ROBINHOOD_CHAIN_ID,
        chainName: "Robinhood Chain",
        explorerUrl: BLOCKSCOUT_URL,
        contract: {
          name: "HardstopVault",
          address: HARDSTOP_VAULT_ADDRESS,
          explorerUrl: `${BLOCKSCOUT_URL}/address/${HARDSTOP_VAULT_ADDRESS}`,
          v3Factory: V3_FACTORY_ADDRESS,
          weth: WETH_ADDRESS,
          usdg: USDG_ADDRESS,
        },
        vaultOwner: live.evalOwner,
        demoOwner: HARDSTOP_DEMO_OWNER,
        usingDemoVault: live.usingDemoVault,
        blockNumber: live.blockNumber,
        livePolicy: live.policy,
        liveVaultBalances: {
          eth: Number(formatEther(live.ethBalanceWei)).toFixed(6),
          usdg: Number(formatUnits(live.usdgBalanceRaw, 6)).toFixed(2),
          dailySpentUsd: Number(formatUnits(live.session.dailySpentUsdg, 6)),
          nonce: Number(live.session.nonce),
        },
        verifiedStocks: VERIFIED_STOCK_TOKENS.map((t) => ({
          symbol: t.symbol,
          name: t.name,
          address: t.address,
          decimals: t.decimals,
          usdgPoolFeePct: `${(t.usdgPoolFee / 10_000).toFixed(2)}%`,
          wethPoolFeePct: `${(t.wethPoolFee / 10_000).toFixed(2)}%`,
          usdgPoolFeeTier: t.usdgPoolFee,
          wethPoolFeeTier: t.wethPoolFee,
          explorerUrl: t.explorerUrl,
        })),
        guardrails: HARDSTOP_RULE_CATALOG,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "s-maxage=15, stale-while-revalidate=30",
        },
      }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Unable to read HardstopVault policy from Robinhood Chain (4663).";
    return NextResponse.json(
      {
        error: "CHAIN_UNAVAILABLE",
        chainId: ROBINHOOD_CHAIN_ID,
        contractAddress: HARDSTOP_VAULT_ADDRESS,
        message,
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
