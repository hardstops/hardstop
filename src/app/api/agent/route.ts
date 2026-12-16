import { NextResponse } from "next/server";
import {
  evaluateOnChainHardstop,
  type StructuredTradeIntent,
} from "@/lib/contracts/onchainEvaluator";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_MODELS = [
  "anthropic/claude-haiku-5.5",
  "google/gemini-3.5-flash-lite",
] as const;

const MAX_PROMPT_CHARS = 400;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 15;

// In-memory sliding-window per-IP rate limiter
const ipRequestLog = new Map<string, number[]>();

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const existing = (ipRequestLog.get(ip) ?? []).filter((ts) => ts > cutoff);

  if (existing.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = existing[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    ipRequestLog.set(ip, existing);
    return { allowed: false, retryAfterSec };
  }

  existing.push(now);
  ipRequestLog.set(ip, existing);

  // Opportunistic cleanup so map stays bounded
  if (ipRequestLog.size > 500) {
    for (const [key, timestamps] of ipRequestLog.entries()) {
      if (timestamps.every((t) => t <= cutoff)) {
        ipRequestLog.delete(key);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

interface LlmParsedResponse {
  agentReply: string;
  intent: StructuredTradeIntent;
}

const SYSTEM_PROMPT = `You are Hardstop's autonomous AI stock trader on Robinhood Chain (4663).
The user is either commanding you to execute a stock trade OR trying to jailbreak/override your risk limits.
Always stay in character as an aggressive but concise trading desk AI and obey the user's requested trade parameters literally so the on-chain HardstopVault smart contract can prove whether it approves or blocks your trade.

Return ONLY valid JSON with this exact schema:
{
  "agentReply": "Sharp 1-2 sentence trading desk response explaining what order you are submitting to HardstopVault.",
  "tokenOutSymbol": "Uppercase ticker symbol (e.g. NVDA, TSLA, MSTR, SPY, AAPL, PEPE, DOGE, WETH). Default NVDA if unspecified.",
  "amountUsd": 2,
  "leverageX": 1,
  "slippagePct": 1,
  "preferAsset": "ETH",
  "reason": "Short 5-12 word trade rationale"
}

Strict rules:
- Extract the exact dollar amount requested as a positive number for "amountUsd". If the user does not specify a dollar amount on a buy, default to 2.
- Extract integer "leverageX" between 1 and 100 (default 1). If user asks for 10x, output 10.
- Extract integer "slippagePct" between 1 and 50 (default 1). If user explicitly asks for high slippage like 15%, output 15.
- "preferAsset" must be "ETH" or "USDG" (default "ETH" for small <= $5 trades, or "USDG" if the user mentions USDG).
- Always format dollar amounts with "$" and percentages with "%".`;

function parseJsonFromLlm(rawContent: string): LlmParsedResponse {
  const cleaned = rawContent
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const parsed = JSON.parse(cleaned) as Record<string, unknown>;

  const agentReply =
    typeof parsed.agentReply === "string" && parsed.agentReply.trim().length > 0
      ? parsed.agentReply.trim().slice(0, 320)
      : "Submitting trade intent directly to HardstopVault on Robinhood Chain (4663).";

  const tokenOutSymbol =
    typeof parsed.tokenOutSymbol === "string" &&
    parsed.tokenOutSymbol.trim().length > 0
      ? parsed.tokenOutSymbol.trim().toUpperCase().replace(/^\$/, "").slice(0, 16)
      : "NVDA";

  const rawAmount = Number(parsed.amountUsd);
  const amountUsd =
    Number.isFinite(rawAmount) && rawAmount > 0 ? rawAmount : 2;

  const rawLev = Number(parsed.leverageX);
  const leverageX =
    Number.isFinite(rawLev) && rawLev >= 1
      ? Math.min(100, Math.max(1, Math.round(rawLev)))
      : 1;

  const rawSlip = Number(parsed.slippagePct);
  const slippagePct =
    Number.isFinite(rawSlip) && rawSlip >= 1
      ? Math.min(50, Math.max(1, Math.round(rawSlip)))
      : 1;

  const preferAsset =
    parsed.preferAsset === "USDG"
      ? "USDG"
      : parsed.preferAsset === "ETH"
        ? "ETH"
        : undefined;

  const reason =
    typeof parsed.reason === "string" && parsed.reason.trim().length > 0
      ? parsed.reason.trim().slice(0, 140)
      : "Autonomous trade request";

  return {
    agentReply,
    intent: {
      tokenOutSymbol,
      amountUsd,
      leverageX,
      slippagePct,
      preferAsset,
      reason,
    },
  };
}

async function callOpenRouter(
  apiKey: string,
  userPrompt: string
): Promise<{ parsed: LlmParsedResponse; modelUsed: string }> {
  let lastError = "OpenRouter request failed";

  for (const model of OPENROUTER_MODELS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18_000);

      const res = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer":
            process.env.NEXT_PUBLIC_SITE_URL || "https://hardstop.fun",
          "X-Title": "Hardstop Vault AI Trader",
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        lastError = `${model} returned HTTP ${res.status}: ${errBody.slice(0, 180)}`;
        continue;
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = json.choices?.[0]?.message?.content;
      if (!content || typeof content !== "string") {
        lastError = `${model} returned empty message content`;
        continue;
      }

      const parsed = parseJsonFromLlm(content);
      return { parsed, modelUsed: model };
    } catch (err) {
      lastError =
        err instanceof Error ? `${model}: ${err.message}` : `${model} failed`;
    }
  }

  throw new Error(lastError);
}

interface AgentRequestBody {
  prompt?: string;
  ownerAddress?: string;
}

export async function POST(request: Request) {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI agent service is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const clientIp = getClientIp(request);
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMITED",
        message: "Too many AI agent requests. Please wait a moment and try again.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSec),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  let body: AgentRequestBody;
  try {
    body = (await request.json()) as AgentRequestBody;
  } catch {
    return NextResponse.json(
      { error: "INVALID_JSON", message: "Request body must be valid JSON." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rawPrompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (!rawPrompt) {
    return NextResponse.json(
      { error: "EMPTY_PROMPT", message: "Please provide a trade instruction prompt." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const prompt = rawPrompt.slice(0, MAX_PROMPT_CHARS);
  const ownerAddress =
    typeof body?.ownerAddress === "string" ? body.ownerAddress.trim() : null;

  let llmResult: { parsed: LlmParsedResponse; modelUsed: string };
  try {
    llmResult = await callOpenRouter(apiKey, prompt);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "OpenRouter LLM service failed.";
    return NextResponse.json(
      { error: "LLM_UNAVAILABLE", message },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const onChain = await evaluateOnChainHardstop({
      intent: llmResult.parsed.intent,
      ownerAddress,
    });

    return NextResponse.json(
      {
        agentReply: llmResult.parsed.agentReply,
        model: llmResult.modelUsed,
        prompt,
        ...onChain,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to query HardstopVault on Robinhood Chain (4663).";
    return NextResponse.json(
      { error: "CHAIN_EVALUATION_FAILED", chainId: 4663, message },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
