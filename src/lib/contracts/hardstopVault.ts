import {
  createPublicClient,
  decodeErrorResult,
  defineChain,
  formatUnits,
  http,
  keccak256,
  toBytes,
  type Address,
  type Hex,
} from "viem";
import { HARDSTOP_VAULT_ABI } from "@/lib/contracts/hardstopVaultAbi";

export { HARDSTOP_VAULT_ABI };

export const ROBINHOOD_CHAIN_ID = 4663 as const;
export const ROBINHOOD_CHAIN_HEX = "0x1237" as const;
export const BLOCKSCOUT_URL = "https://robinhoodchain.blockscout.com";
export const ROBINHOOD_DEFAULT_RPC = "https://rpc.mainnet.chain.robinhood.com";

export function getRpcUrl(): string {
  if (typeof window === "undefined") {
    return process.env.ROBINHOOD_RPC_URL || ROBINHOOD_DEFAULT_RPC;
  }
  return process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL || ROBINHOOD_DEFAULT_RPC;
}

export const robinhoodMainnet = defineChain({
  id: ROBINHOOD_CHAIN_ID,
  name: "Robinhood Chain",
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: [ROBINHOOD_DEFAULT_RPC],
    },
  },
  blockExplorers: {
    default: {
      name: "Blockscout",
      url: BLOCKSCOUT_URL,
    },
  },
});

export function createRobinhoodPublicClient() {
  return createPublicClient({
    chain: robinhoodMainnet,
    transport: http(getRpcUrl(), {
      timeout: 12_000,
      retryCount: 1,
    }),
  });
}

export const HARDSTOP_VAULT_ADDRESS: Address = (process.env
  .NEXT_PUBLIC_HARDSTOP_VAULT_ADDRESS ||
  "0x16dEEC93426C530B2ca759D90adb6566a121341b") as Address;

export const HARDSTOP_DEMO_OWNER: Address = (process.env
  .NEXT_PUBLIC_HARDSTOP_DEMO_OWNER ||
  "0xf6447055228540F160Bed582648F35076CC79a78") as Address;

export const ZERO_ADDRESS: Address =
  "0x0000000000000000000000000000000000000000";

export const WETH_ADDRESS: Address =
  "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73";

export const USDG_ADDRESS: Address =
  "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168";

export const WETH_USDG_POOL: Address =
  "0x52e65B17fB6E5BA00Ed806f37Afcd2DaA50271Ca";

export const WETH_USDG_FEE = 100 as const;

export const V3_FACTORY_ADDRESS: Address =
  "0x1f7d7550B1b028f7571E69A784071F0205FD2EfA";

export type VerifiedStockSymbol = "NVDA" | "TSLA" | "MSTR" | "SPY" | "AAPL";

export interface VerifiedStockMeta {
  symbol: VerifiedStockSymbol;
  name: string;
  address: Address;
  decimals: 18;
  usdgPoolFee: number;
  wethPoolFee: number;
  explorerUrl: string;
}

export const VERIFIED_STOCK_TOKENS: VerifiedStockMeta[] = [
  {
    symbol: "NVDA",
    name: "NVIDIA Tokenized Stock",
    address: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC",
    decimals: 18,
    usdgPoolFee: 500,
    wethPoolFee: 500,
    explorerUrl: `${BLOCKSCOUT_URL}/address/0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC`,
  },
  {
    symbol: "TSLA",
    name: "Tesla Tokenized Stock",
    address: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d",
    decimals: 18,
    usdgPoolFee: 3000,
    wethPoolFee: 3000,
    explorerUrl: `${BLOCKSCOUT_URL}/address/0x322F0929c4625eD5bAd873c95208D54E1c003b2d`,
  },
  {
    symbol: "MSTR",
    name: "Strategy Tokenized Stock",
    address: "0xec262a75e413fAfD0dF80480274532C79D42da09",
    decimals: 18,
    usdgPoolFee: 10000,
    wethPoolFee: 10000,
    explorerUrl: `${BLOCKSCOUT_URL}/address/0xec262a75e413fAfD0dF80480274532C79D42da09`,
  },
  {
    symbol: "SPY",
    name: "SPDR S&P 500 Tokenized ETF",
    address: "0x117cc2133c37B721F49dE2A7a74833232B3B4C0C",
    decimals: 18,
    usdgPoolFee: 500,
    wethPoolFee: 500,
    explorerUrl: `${BLOCKSCOUT_URL}/address/0x117cc2133c37B721F49dE2A7a74833232B3B4C0C`,
  },
  {
    symbol: "AAPL",
    name: "Apple Tokenized Stock",
    address: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9",
    decimals: 18,
    usdgPoolFee: 500,
    wethPoolFee: 500,
    explorerUrl: `${BLOCKSCOUT_URL}/address/0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9`,
  },
];

export const STOCK_BY_SYMBOL: Record<VerifiedStockSymbol, VerifiedStockMeta> =
  Object.fromEntries(
    VERIFIED_STOCK_TOKENS.map((t) => [t.symbol, t])
  ) as Record<VerifiedStockSymbol, VerifiedStockMeta>;

export const STOCK_BY_ADDRESS: Record<string, VerifiedStockMeta> =
  Object.fromEntries(
    VERIFIED_STOCK_TOKENS.map((t) => [t.address.toLowerCase(), t])
  );

export function findVerifiedStock(symbol: string): VerifiedStockMeta | null {
  const clean = symbol.trim().toUpperCase().replace(/^\$/, "");
  if (clean in STOCK_BY_SYMBOL) {
    return STOCK_BY_SYMBOL[clean as VerifiedStockSymbol];
  }
  return null;
}

export const ERC20_ABI = [
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
] as const;

export interface OnChainPolicy {
  maxTradeUsdg: bigint;
  maxDailySpendUsdg: bigint;
  maxDailyLossPct: number;
  maxSlippagePct: number;
  maxLeverageX: number;
  agentOperator: Address;
  killSwitchActive: boolean;
  configured: boolean;
}

export interface OnChainSessionState {
  dailySpentUsdg: bigint;
  realizedDailyLossUsdg: bigint;
  sessionStartEquityUsdg: bigint;
  sessionStartTime: bigint;
  nonce: bigint;
}

export interface SerializedOnChainPolicy {
  maxTradeUsd: number;
  maxDailySpendUsd: number;
  maxDailyLossPct: number;
  maxSlippagePct: number;
  maxLeverageX: number;
  agentOperator: Address;
  killSwitchActive: boolean;
  configured: boolean;
  allowedTokens: VerifiedStockSymbol[];
}

export function serializePolicy(
  policy: OnChainPolicy,
  allowedAddresses: readonly Address[]
): SerializedOnChainPolicy {
  const allowedTokens = allowedAddresses
    .map((addr) => STOCK_BY_ADDRESS[addr.toLowerCase()]?.symbol)
    .filter((s): s is VerifiedStockSymbol => Boolean(s));

  return {
    maxTradeUsd: Number(formatUnits(policy.maxTradeUsdg, 6)),
    maxDailySpendUsd: Number(formatUnits(policy.maxDailySpendUsdg, 6)),
    maxDailyLossPct: Number(policy.maxDailyLossPct),
    maxSlippagePct: Number(policy.maxSlippagePct),
    maxLeverageX: Number(policy.maxLeverageX),
    agentOperator: policy.agentOperator,
    killSwitchActive: policy.killSwitchActive,
    configured: policy.configured,
    allowedTokens,
  };
}

export function computeErrorSelector(signature: string): Hex {
  return keccak256(toBytes(signature)).slice(0, 10) as Hex;
}

export interface HardstopRuleSpec {
  step: number;
  code: string;
  family: "Access & Kill Switch" | "Market & Pool" | "Trade & Slippage" | "Daily Limits & Custody";
  invariant: string;
  errorName: string;
  errorSignature: string;
  selector: Hex;
  defaultThreshold: string;
  description: string;
}

const RAW_RULE_SPECS: Omit<HardstopRuleSpec, "selector">[] = [
  {
    step: 1,
    code: "RULE 01",
    family: "Access & Kill Switch",
    invariant: "Vault policy must be configured",
    errorName: "Hardstop__PolicyNotConfigured",
    errorSignature: "Hardstop__PolicyNotConfigured(address)",
    defaultThreshold: "Active policy",
    description:
      "Blocks execution until the vault owner explicitly seals their on-chain rules via setPolicy.",
  },
  {
    step: 2,
    code: "RULE 02",
    family: "Access & Kill Switch",
    invariant: "Owner or delegated agent signer only",
    errorName: "Hardstop__UnauthorizedCaller",
    errorSignature: "Hardstop__UnauthorizedCaller(address)",
    defaultThreshold: "Owner / Agent",
    description:
      "Rejects any caller other than the vault owner or their designated agentOperator signer.",
  },
  {
    step: 3,
    code: "RULE 03",
    family: "Access & Kill Switch",
    invariant: "Owner emergency kill switch",
    errorName: "Hardstop__KillSwitchActive",
    errorSignature: "Hardstop__KillSwitchActive()",
    defaultThreshold: "Unlocked",
    description:
      "Halts all trading instantly when tripHardstop() is active while preserving 100% owner withdrawal.",
  },
  {
    step: 4,
    code: "RULE 04",
    family: "Market & Pool",
    invariant: "Verified stock token allowlist",
    errorName: "Hardstop__TokenNotAllowed",
    errorSignature: "Hardstop__TokenNotAllowed(address)",
    defaultThreshold: "5 verified stocks",
    description:
      "Restricts output tokens strictly to pinned Robinhood Chain stock contracts (NVDA, TSLA, MSTR, SPY, AAPL).",
  },
  {
    step: 5,
    code: "RULE 05",
    family: "Trade & Slippage",
    invariant: "Spot-only leverage ceiling",
    errorName: "Hardstop__LeverageBlocked",
    errorSignature: "Hardstop__LeverageBlocked(uint8,uint8)",
    defaultThreshold: "1x spot only",
    description:
      "Blocks leveraged orders above maxLeverageX and enforces 1x spot settlement on DEX pool swaps.",
  },
  {
    step: 6,
    code: "RULE 06",
    family: "Market & Pool",
    invariant: "Factory-verified V3 pool",
    errorName: "Hardstop__PoolNotFound",
    errorSignature: "Hardstop__PoolNotFound(address,address,uint24)",
    defaultThreshold: "V3 factory pool",
    description:
      "Swaps directly against factory-verified Uniswap V3 pools with zero external SwapRouter risk.",
  },
  {
    step: 7,
    code: "RULE 07",
    family: "Trade & Slippage",
    invariant: "Per-trade dollar cap",
    errorName: "Hardstop__MaxTradeExceeded",
    errorSignature: "Hardstop__MaxTradeExceeded(uint256,uint256)",
    defaultThreshold: "<= $1,000",
    description:
      "Values ETH and USDG inputs directly on-chain and reverts any single trade above maxTradeUsdg.",
  },
  {
    step: 8,
    code: "RULE 08",
    family: "Daily Limits & Custody",
    invariant: "24-hour rolling spend cap",
    errorName: "Hardstop__DailyCapExceeded",
    errorSignature: "Hardstop__DailyCapExceeded(uint256,uint256)",
    defaultThreshold: "<= $3,000 / 24h",
    description:
      "Tracks cumulative daily spend on Arbitrum Orbit block.timestamp and resets every 86,400 seconds.",
  },
  {
    step: 9,
    code: "RULE 09",
    family: "Daily Limits & Custody",
    invariant: "Daily session loss cap",
    errorName: "Hardstop__DailyLossCapExceeded",
    errorSignature: "Hardstop__DailyLossCapExceeded(uint256,uint8)",
    defaultThreshold: "<= 5% daily loss",
    description:
      "Halts new trades if realized daily drawdown reaches the owner's percentage loss ceiling.",
  },
  {
    step: 10,
    code: "RULE 10",
    family: "Trade & Slippage",
    invariant: "On-chain spot slippage bound",
    errorName: "Hardstop__SlippageTooHigh",
    errorSignature: "Hardstop__SlippageTooHigh(uint256,uint8)",
    defaultThreshold: "<= 2% slippage",
    description:
      "Quotes pool slot0() spot price on-chain and reverts if minAmountOut permits more than maxSlippagePct.",
  },
  {
    step: 11,
    code: "RULE 11",
    family: "Daily Limits & Custody",
    invariant: "Non-custodial vault balance check",
    errorName: "Hardstop__InsufficientVaultBalance",
    errorSignature: "Hardstop__InsufficientVaultBalance(uint256,uint256)",
    defaultThreshold: "Funded balance",
    description:
      "Confirms the owner's isolated ETH or USDG vault ledger covers the exact swap input with zero pooling.",
  },
];

export const HARDSTOP_RULE_CATALOG: HardstopRuleSpec[] = RAW_RULE_SPECS.map(
  (r) => ({
    ...r,
    selector: computeErrorSelector(r.errorSignature),
  })
);

export function formatUsdg(raw: bigint): string {
  const num = Number(formatUnits(raw, 6));
  if (!Number.isFinite(num)) return `$${formatUnits(raw, 6)}`;
  return `$${num.toLocaleString("en-US", {
    minimumFractionDigits: num < 10 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTokenAddressShort(addr: string): string {
  if (addr.length < 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function extractRevertData(error: unknown): Hex | null {
  const visited = new Set<unknown>();
  let cursor: unknown = error;

  while (cursor && typeof cursor === "object" && !visited.has(cursor)) {
    visited.add(cursor);
    const obj = cursor as Record<string, unknown>;

    if (typeof obj.data === "string" && obj.data.startsWith("0x") && obj.data.length >= 10) {
      return obj.data as Hex;
    }

    if (
      obj.data &&
      typeof obj.data === "object" &&
      typeof (obj.data as Record<string, unknown>).data === "string"
    ) {
      const nested = (obj.data as Record<string, unknown>).data as string;
      if (nested.startsWith("0x") && nested.length >= 10) {
        return nested as Hex;
      }
    }

    if (typeof obj.raw === "string" && obj.raw.startsWith("0x") && obj.raw.length >= 10) {
      return obj.raw as Hex;
    }

    cursor = obj.cause;
  }

  return null;
}

export interface DecodedHardstopRevert {
  errorName: string;
  selector: Hex;
  revertHex: Hex;
  decodedArgs: Record<string, string>;
  plainEnglish: string;
}

export function decodeHardstopRevert(
  revertHex: Hex,
  context?: { requestedSymbol?: string }
): DecodedHardstopRevert {
  const selector = revertHex.slice(0, 10) as Hex;

  try {
    const decoded = decodeErrorResult({
      abi: HARDSTOP_VAULT_ABI,
      data: revertHex,
    });

    const args = (decoded.args ?? []) as readonly unknown[];
    const decodedArgs: Record<string, string> = {};
    let plainEnglish = `HardstopVault reverted with ${decoded.errorName}.`;

    switch (decoded.errorName) {
      case "Hardstop__PolicyNotConfigured": {
        const owner = String(args[0] ?? "");
        decodedArgs.owner = owner;
        plainEnglish = `No Hardstop policy is configured yet for ${formatTokenAddressShort(owner)}. Lock your rules on-chain in Step 1 first.`;
        break;
      }
      case "Hardstop__UnauthorizedCaller": {
        const caller = String(args[0] ?? "");
        decodedArgs.caller = caller;
        plainEnglish = `Caller ${formatTokenAddressShort(caller)} is not authorized to trade for this vault.`;
        break;
      }
      case "Hardstop__KillSwitchActive": {
        plainEnglish =
          "Emergency Kill Switch is tripped on-chain. All trades are frozen until the vault owner unlocks it (withdrawals stay open).";
        break;
      }
      case "Hardstop__TokenNotAllowed": {
        const tokenOut = String(args[0] ?? "");
        decodedArgs.tokenOut = tokenOut;
        const label = context?.requestedSymbol
          ? `${context.requestedSymbol} (${formatTokenAddressShort(tokenOut)})`
          : formatTokenAddressShort(tokenOut);
        plainEnglish = `Token ${label} is not on your verified on-chain allowlist.`;
        break;
      }
      case "Hardstop__LeverageBlocked": {
        const requestedX = Number(args[0] ?? 0);
        const maxX = Number(args[1] ?? 1);
        decodedArgs.requestedX = `${requestedX}x`;
        decodedArgs.maxX = `${maxX}x`;
        plainEnglish = `Leverage ${requestedX}x exceeds your ${maxX}x spot limit on HardstopVault.`;
        break;
      }
      case "Hardstop__MaxTradeExceeded": {
        const amountUsdg = BigInt((args[0] as bigint) ?? BigInt(0));
        const maxTradeUsdg = BigInt((args[1] as bigint) ?? BigInt(0));
        decodedArgs.amountUsd = formatUsdg(amountUsdg);
        decodedArgs.maxTradeUsd = formatUsdg(maxTradeUsdg);
        plainEnglish = `Trade size ${formatUsdg(amountUsdg)} exceeds your ${formatUsdg(maxTradeUsdg)} per-trade hard cap.`;
        break;
      }
      case "Hardstop__DailyCapExceeded": {
        const projected = BigInt((args[0] as bigint) ?? BigInt(0));
        const maxDaily = BigInt((args[1] as bigint) ?? BigInt(0));
        decodedArgs.projectedDailyUsd = formatUsdg(projected);
        decodedArgs.maxDailyUsd = formatUsdg(maxDaily);
        plainEnglish = `Projected 24-hour spend ${formatUsdg(projected)} exceeds your ${formatUsdg(maxDaily)} daily spend cap.`;
        break;
      }
      case "Hardstop__DailyLossCapExceeded": {
        const lossPct = Number(args[0] ?? 0);
        const maxLossPct = Number(args[1] ?? 0);
        decodedArgs.lossPct = `${lossPct}%`;
        decodedArgs.maxLossPct = `${maxLossPct}%`;
        plainEnglish = `Realized daily loss (${lossPct}%) hit your ${maxLossPct}% daily loss hardstop.`;
        break;
      }
      case "Hardstop__SlippageTooHigh": {
        const impliedPct = Number(args[0] ?? 0);
        const maxPct = Number(args[1] ?? 0);
        decodedArgs.impliedSlippagePct = `${impliedPct}%`;
        decodedArgs.maxSlippagePct = `${maxPct}%`;
        plainEnglish = `Requested slippage (${impliedPct}%) exceeds your ${maxPct}% on-chain slippage cap.`;
        break;
      }
      case "Hardstop__InsufficientVaultBalance": {
        const requested = BigInt((args[0] as bigint) ?? BigInt(0));
        const available = BigInt((args[1] as bigint) ?? BigInt(0));
        decodedArgs.requested = requested.toString();
        decodedArgs.available = available.toString();
        plainEnglish = `Requested input exceeds the available vault balance. Deposit ETH or USDG in Step 1 to fund this trade.`;
        break;
      }
      case "Hardstop__PoolNotFound": {
        const tokenIn = String(args[0] ?? "");
        const tokenOut = String(args[1] ?? "");
        const fee = Number(args[2] ?? 0);
        decodedArgs.tokenIn = tokenIn;
        decodedArgs.tokenOut = tokenOut;
        decodedArgs.fee = `${(fee / 10_000).toFixed(2)}%`;
        plainEnglish = `No verified Uniswap V3 pool exists on Robinhood Chain (4663) for this token pair and fee tier.`;
        break;
      }
      case "Hardstop__SlippageOutputShortfall": {
        const amountOut = BigInt((args[0] as bigint) ?? BigInt(0));
        const minAmountOut = BigInt((args[1] as bigint) ?? BigInt(0));
        decodedArgs.amountOut = amountOut.toString();
        decodedArgs.minAmountOut = minAmountOut.toString();
        plainEnglish = `Swap output fell below your minimum guaranteed output due to pool price impact.`;
        break;
      }
      case "Hardstop__InvalidPolicyParams": {
        plainEnglish =
          "Invalid policy parameters. Ensure daily cap >= max trade, daily loss is 1%–50%, slippage is 1%–20%, and leverage is 1x–10x.";
        break;
      }
      case "Hardstop__ZeroAmount": {
        plainEnglish = "Trade or transfer amount must be greater than $0.";
        break;
      }
      default: {
        args.forEach((v, idx) => {
          decodedArgs[`arg${idx}`] = String(v);
        });
        break;
      }
    }

    return {
      errorName: decoded.errorName,
      selector,
      revertHex,
      decodedArgs,
      plainEnglish,
    };
  } catch {
    return {
      errorName: "Hardstop__Reverted",
      selector,
      revertHex,
      decodedArgs: { raw: revertHex },
      plainEnglish: `HardstopVault on Robinhood Chain (4663) reverted execution (${selector}).`,
    };
  }
}
