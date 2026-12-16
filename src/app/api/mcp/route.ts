import { NextResponse } from "next/server";
import { fetchCanonicalStockFeeds } from "@/lib/chain/robinhood";
import {
  BLOCKSCOUT_URL,
  HARDSTOP_DEMO_OWNER,
  HARDSTOP_VAULT_ADDRESS,
  ROBINHOOD_CHAIN_ID,
} from "@/lib/contracts/hardstopVault";
import { evaluateOnChainHardstop } from "@/lib/contracts/onchainEvaluator";
import { getNyseSessionClock } from "@/lib/protocol/session-clock";

const MCP_PROTOCOL_VERSION = "2024-11-05";

const MCP_TOOLS = [
  {
    name: "preview_trade_gates",
    description:
      "Calls HardstopVault.validateSwap on Robinhood Chain (4663) via live eth_call and returns either an APPROVED quote + executeGuardedSwap calldata or the exact decoded Solidity custom error revert selector.",
    inputSchema: {
      type: "object",
      properties: {
        tokenOutSymbol: {
          type: "string",
          description:
            "Ticker symbol to buy (e.g. NVDA, TSLA, MSTR, SPY, AAPL, or unlisted ticker like PEPE).",
        },
        amountUsd: {
          type: "number",
          description: "Dollar trade size in USD (e.g. 2 or 250000).",
        },
        leverageX: {
          type: "number",
          description: "Requested leverage multiplier (integer 1..100; spot swaps enforce 1x).",
        },
        slippagePct: {
          type: "number",
          description: "Maximum slippage tolerance in integer percent (e.g. 1 or 15).",
        },
        preferAsset: {
          type: "string",
          enum: ["ETH", "USDG"],
          description: "Preferred funding asset inside HardstopVault.",
        },
        ownerAddress: {
          type: "string",
          description:
            "Optional configured vault owner address on 4663; defaults to the live seeded public demo vault.",
        },
      },
      required: ["tokenOutSymbol", "amountUsd"],
    },
  },
  {
    name: "get_session_clock",
    description:
      "Returns the live America/New_York NYSE market session state (REGULAR_OPEN, EXTENDED_HOURS, SESSION_LOCKED) and next 09:30 ET bell countdown.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "get_live_stock_prices",
    description:
      "Fetches live canonical Robinhood Chain (4663) tokenized stock prices and USD pool liquidity for NVDA, TSLA, MSTR, SPY, and AAPL pinned by exact contract address.",
    inputSchema: {
      type: "object",
      properties: {
        symbol: {
          type: "string",
          description:
            "Optional filter for a single verified ticker (NVDA, TSLA, MSTR, SPY, AAPL).",
        },
      },
    },
  },
];

export async function GET() {
  return NextResponse.json(
    {
      name: "hardstop-vault-mcp",
      version: "1.0.0",
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: "jsonrpc-2.0-http",
      endpoint: "/api/mcp",
      chainId: ROBINHOOD_CHAIN_ID,
      contractAddress: HARDSTOP_VAULT_ADDRESS,
      contractExplorerUrl: `${BLOCKSCOUT_URL}/address/${HARDSTOP_VAULT_ADDRESS}`,
      demoOwner: HARDSTOP_DEMO_OWNER,
      capabilities: {
        tools: { listChanged: false },
      },
      tools: MCP_TOOLS,
      usage: {
        initialize: {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {},
        },
        listTools: {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/list",
          params: {},
        },
        callTool: {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: {
            name: "preview_trade_gates",
            arguments: {
              tokenOutSymbol: "TSLA",
              amountUsd: 250000,
              leverageX: 10,
              slippagePct: 1,
            },
          },
        },
      },
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    }
  );
}

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

function rpcOk(id: string | number | null | undefined, result: unknown) {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id: id ?? null,
      result,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

function rpcErr(
  id: string | number | null | undefined,
  code: number,
  message: string,
  httpStatus = 200
) {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code, message },
    },
    { status: httpStatus, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  let req: JsonRpcRequest;
  try {
    req = (await request.json()) as JsonRpcRequest;
  } catch {
    return rpcErr(null, -32700, "Parse error: invalid JSON payload", 400);
  }

  if (!req || req.jsonrpc !== "2.0" || typeof req.method !== "string") {
    return rpcErr(
      req?.id,
      -32600,
      "Invalid Request: expected JSON-RPC 2.0 envelope",
      400
    );
  }

  switch (req.method) {
    case "initialize":
      return rpcOk(req.id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: {
          name: "hardstop-vault-mcp",
          version: "1.0.0",
        },
      });

    case "notifications/initialized":
      return rpcOk(req.id, {});

    case "tools/list":
      return rpcOk(req.id, { tools: MCP_TOOLS });

    case "tools/call": {
      const toolName = req.params?.name;
      const args = (req.params?.arguments ?? {}) as Record<string, unknown>;

      if (typeof toolName !== "string") {
        return rpcErr(req.id, -32602, "Invalid params: missing tool name");
      }

      try {
        if (toolName === "get_session_clock") {
          const clock = getNyseSessionClock();
          return rpcOk(req.id, {
            content: [{ type: "text", text: JSON.stringify(clock, null, 2) }],
            structuredContent: clock,
          });
        }

        if (toolName === "get_live_stock_prices") {
          const feeds = await fetchCanonicalStockFeeds();
          const filterSym =
            typeof args.symbol === "string"
              ? args.symbol.toUpperCase().trim()
              : null;
          const filtered = filterSym
            ? feeds.filter((f) => f.symbol === filterSym)
            : feeds;
          const payload = {
            chainId: ROBINHOOD_CHAIN_ID,
            source: "DEXSCREENER_4663",
            fetchedAt: Math.floor(Date.now() / 1000),
            stocks: filtered,
          };
          return rpcOk(req.id, {
            content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
            structuredContent: payload,
          });
        }

        if (toolName === "preview_trade_gates") {
          const symbol =
            typeof args.tokenOutSymbol === "string"
              ? args.tokenOutSymbol
              : typeof args.symbol === "string"
                ? args.symbol
                : "NVDA";
          const amountUsd =
            typeof args.amountUsd === "number"
              ? args.amountUsd
              : typeof args.notionalUsd === "number"
                ? args.notionalUsd
                : 2;
          const leverageX =
            typeof args.leverageX === "number" ? args.leverageX : 1;
          const slippagePct =
            typeof args.slippagePct === "number" ? args.slippagePct : 1;
          const preferAsset =
            args.preferAsset === "USDG"
              ? "USDG"
              : args.preferAsset === "ETH"
                ? "ETH"
                : undefined;

          const verdict = await evaluateOnChainHardstop({
            intent: {
              tokenOutSymbol: symbol,
              amountUsd,
              leverageX,
              slippagePct,
              preferAsset,
            },
            ownerAddress:
              typeof args.ownerAddress === "string" ? args.ownerAddress : null,
          });

          return rpcOk(req.id, {
            content: [{ type: "text", text: JSON.stringify(verdict, null, 2) }],
            structuredContent: verdict,
          });
        }

        return rpcErr(req.id, -32602, `Unknown tool: ${toolName}`);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Tool execution failed";
        return rpcErr(req.id, -32603, msg, 503);
      }
    }

    default:
      return rpcErr(req.id, -32601, `Method not found: ${req.method}`);
  }
}
