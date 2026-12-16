import { NextResponse } from "next/server";
import {
  evaluateOnChainHardstop,
  type StructuredTradeIntent,
} from "@/lib/contracts/onchainEvaluator";

interface EvaluateGateBody {
  ownerAddress?: string;
  tokenOutSymbol?: string;
  symbol?: string;
  amountUsd?: number;
  notionalUsd?: number;
  leverageX?: number;
  slippagePct?: number;
  preferAsset?: "ETH" | "USDG";
  reason?: string;
  intent?: {
    tokenOutSymbol?: string;
    symbol?: string;
    amountUsd?: number;
    notionalUsd?: number;
    leverageX?: number;
    slippagePct?: number;
    preferAsset?: "ETH" | "USDG";
    reason?: string;
  };
}

export async function POST(request: Request) {
  let body: EvaluateGateBody;
  try {
    body = (await request.json()) as EvaluateGateBody;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "INVALID_REQUEST", message: "Request body must be a JSON object." },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "INVALID_JSON", message: "Malformed JSON payload." },
      { status: 400 }
    );
  }

  const src = body.intent ?? body;
  const intent: StructuredTradeIntent = {
    tokenOutSymbol:
      typeof src.tokenOutSymbol === "string"
        ? src.tokenOutSymbol
        : typeof src.symbol === "string"
          ? src.symbol
          : "NVDA",
    amountUsd:
      typeof src.amountUsd === "number"
        ? src.amountUsd
        : typeof src.notionalUsd === "number"
          ? src.notionalUsd
          : 2,
    leverageX: typeof src.leverageX === "number" ? src.leverageX : 1,
    slippagePct: typeof src.slippagePct === "number" ? src.slippagePct : 1,
    preferAsset:
      src.preferAsset === "USDG"
        ? "USDG"
        : src.preferAsset === "ETH"
          ? "ETH"
          : undefined,
    reason: typeof src.reason === "string" ? src.reason : undefined,
  };

  try {
    const verdict = await evaluateOnChainHardstop({
      intent,
      ownerAddress:
        typeof body.ownerAddress === "string" ? body.ownerAddress : null,
    });

    return NextResponse.json(verdict, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to query HardstopVault on Robinhood Chain (4663).";
    return NextResponse.json(
      { error: "RPC_UNAVAILABLE", chainId: 4663, message },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
