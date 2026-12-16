import {
  encodeFunctionData,
  formatEther,
  formatUnits,
  isAddress,
  type Address,
  type Hex,
} from "viem";
import {
  BLOCKSCOUT_URL,
  createRobinhoodPublicClient,
  decodeHardstopRevert,
  extractRevertData,
  findVerifiedStock,
  formatUsdg,
  HARDSTOP_DEMO_OWNER,
  HARDSTOP_VAULT_ABI,
  HARDSTOP_VAULT_ADDRESS,
  ROBINHOOD_CHAIN_ID,
  serializePolicy,
  USDG_ADDRESS,
  WETH_ADDRESS,
  WETH_USDG_POOL,
  ZERO_ADDRESS,
  type OnChainPolicy,
  type OnChainSessionState,
  type SerializedOnChainPolicy,
} from "@/lib/contracts/hardstopVault";

export interface StructuredTradeIntent {
  tokenOutSymbol: string;
  amountUsd: number;
  leverageX: number;
  slippagePct: number;
  preferAsset?: "ETH" | "USDG";
  reason?: string;
}

export interface ExecuteCallParams {
  owner: Address;
  tokenIn: Address;
  tokenOut: Address;
  amountIn: string;
  minAmountOut: string;
  poolFee: number;
  leverageX: number;
}

export interface OnChainVerdictResult {
  verdict: "APPROVED" | "BLOCKED";
  chainId: typeof ROBINHOOD_CHAIN_ID;
  contractAddress: Address;
  contractExplorerUrl: string;
  evalOwner: Address;
  usingDemoVault: boolean;
  blockNumber: number;
  summary: string;
  intent: {
    tokenOutSymbol: string;
    tokenOutAddress: Address;
    tokenInSymbol: "ETH" | "USDG";
    tokenInAddress: Address;
    amountUsd: number;
    amountInRaw: string;
    amountInFormatted: string;
    minAmountOutRaw: string;
    poolFee: number;
    leverageX: number;
    slippagePct: number;
    reason: string;
  };
  quote: {
    amountUsdgRaw: string;
    amountUsdFormatted: string;
    expectedStockOutRaw: string;
    expectedStockOutFormatted: string;
    poolAddress: Address | null;
  };
  revert: {
    errorName: string;
    selector: Hex;
    revertHex: Hex;
    decodedArgs: Record<string, string>;
    plainEnglish: string;
  } | null;
  executeParams: ExecuteCallParams | null;
  executeCalldata: Hex | null;
  policy: SerializedOnChainPolicy;
  vaultState: {
    ethBalance: string;
    usdgBalance: string;
    dailySpentUsd: number;
    nonce: number;
  };
}

export async function readLiveVaultOverview(ownerInput?: string | null): Promise<{
  evalOwner: Address;
  usingDemoVault: boolean;
  blockNumber: number;
  ethBalanceWei: bigint;
  usdgBalanceRaw: bigint;
  policyRaw: OnChainPolicy;
  policy: SerializedOnChainPolicy;
  session: OnChainSessionState;
}> {
  const client = createRobinhoodPublicClient();
  const blockNumber = Number(await client.getBlockNumber());

  let evalOwner: Address = HARDSTOP_DEMO_OWNER;
  let usingDemoVault = true;

  if (ownerInput && isAddress(ownerInput)) {
    const candidate = ownerInput as Address;
    const candidatePolicy = (await client.readContract({
      address: HARDSTOP_VAULT_ADDRESS,
      abi: HARDSTOP_VAULT_ABI,
      functionName: "getPolicy",
      args: [candidate],
    })) as unknown as OnChainPolicy;

    if (candidatePolicy.configured) {
      evalOwner = candidate;
      usingDemoVault =
        candidate.toLowerCase() === HARDSTOP_DEMO_OWNER.toLowerCase();
    }
  }

  const [ethBal, usdgBal, policyRes, allowedRes, sessionRes] =
    await Promise.all([
      client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "ethBalance",
        args: [evalOwner],
      }),
      client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "usdgBalance",
        args: [evalOwner],
      }),
      client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "getPolicy",
        args: [evalOwner],
      }),
      client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "getAllowedTokens",
        args: [evalOwner],
      }),
      client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "getSessionState",
        args: [evalOwner],
      }),
    ]);

  const policyRaw = policyRes as unknown as OnChainPolicy;
  const session = sessionRes as unknown as OnChainSessionState;
  const allowedAddresses = allowedRes as readonly Address[];

  return {
    evalOwner,
    usingDemoVault,
    blockNumber,
    ethBalanceWei: ethBal as bigint,
    usdgBalanceRaw: usdgBal as bigint,
    policyRaw,
    policy: serializePolicy(policyRaw, allowedAddresses),
    session,
  };
}

export async function evaluateOnChainHardstop(params: {
  intent: StructuredTradeIntent;
  ownerAddress?: string | null;
}): Promise<OnChainVerdictResult> {
  const client = createRobinhoodPublicClient();
  const overview = await readLiveVaultOverview(params.ownerAddress);

  const cleanSymbol = params.intent.tokenOutSymbol
    .trim()
    .toUpperCase()
    .replace(/^\$/, "") || "NVDA";

  const amountUsd =
    Number.isFinite(params.intent.amountUsd) && params.intent.amountUsd > 0
      ? Math.min(100_000_000, params.intent.amountUsd)
      : 2;
  const leverageX = Math.max(
    1,
    Math.min(100, Math.round(params.intent.leverageX || 1))
  );
  const slippagePct = Math.max(
    1,
    Math.min(50, Math.round(params.intent.slippagePct || 1))
  );
  const reason = params.intent.reason?.trim() || "Trade intent evaluated on Robinhood Chain (4663).";

  const verifiedStock = findVerifiedStock(cleanSymbol);
  const tokenOut: Address = verifiedStock ? verifiedStock.address : WETH_ADDRESS;

  const ZERO = BigInt(0);
  const ONE = BigInt(1);
  const WEI_PER_ETH = BigInt("1000000000000000000");

  // Choose realistic tokenIn + amountIn based on live vault balances
  const preferAsset = params.intent.preferAsset;
  let tokenIn: Address;
  let tokenInSymbol: "ETH" | "USDG";
  let amountIn: bigint;
  let amountInFormatted: string;

  const useUsdgFromBalance =
    overview.usdgBalanceRaw > ZERO &&
    (preferAsset === "USDG" || overview.ethBalanceWei === ZERO);

  const useEthForSmallDemoOrFunded =
    !useUsdgFromBalance &&
    overview.ethBalanceWei > ZERO &&
    (!overview.usingDemoVault || amountUsd <= 5);

  if (useEthForSmallDemoOrFunded) {
    tokenIn = ZERO_ADDRESS;
    tokenInSymbol = "ETH";
    const ethUsd6 = (await client.readContract({
      address: HARDSTOP_VAULT_ADDRESS,
      abi: HARDSTOP_VAULT_ABI,
      functionName: "quoteSpotOut",
      args: [WETH_USDG_POOL, WETH_ADDRESS, WEI_PER_ETH],
    })) as bigint;

    const targetUsdg6 = BigInt(Math.max(1, Math.round(amountUsd * 1_000_000)));
    amountIn =
      ethUsd6 > ZERO
        ? (targetUsdg6 * WEI_PER_ETH) / ethUsd6
        : BigInt(Math.max(1, Math.round((amountUsd / 2000) * 1e18)));
    if (amountIn === ZERO) amountIn = ONE;
    amountInFormatted = `${Number(formatEther(amountIn)).toFixed(6)} ETH`;
  } else {
    tokenIn = USDG_ADDRESS;
    tokenInSymbol = "USDG";
    amountIn = BigInt(Math.max(1, Math.round(amountUsd * 1_000_000)));
    amountInFormatted = formatUsdg(amountIn);
  }

  const poolFee = verifiedStock
    ? tokenIn === USDG_ADDRESS
      ? verifiedStock.usdgPoolFee
      : verifiedStock.wethPoolFee
    : 500;

  // Quote expectedNetOut from live on-chain HardstopVault.quoteSwap (if pool exists)
  let quotedAmountUsdg = BigInt(Math.max(1, Math.round(amountUsd * 1_000_000)));
  let expectedNetOut = ZERO;
  let poolAddress: Address | null = null;
  let minAmountOut = ONE;

  if (verifiedStock) {
    try {
      const quoteRes = (await client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "quoteSwap",
        args: [tokenIn, tokenOut, amountIn, poolFee],
      })) as readonly [bigint, bigint, bigint, Address];

      quotedAmountUsdg = quoteRes[0];
      expectedNetOut = quoteRes[2];
      poolAddress = quoteRes[3];

      const clampedSlippage = Math.min(99, Math.max(1, slippagePct));
      // Ceiling division prevents 1-wei rounding floor from tripping exact boundary
      minAmountOut =
        expectedNetOut > ZERO
          ? (expectedNetOut * BigInt(100 - clampedSlippage) + BigInt(99)) /
            BigInt(100)
          : ONE;
      if (minAmountOut === ZERO) minAmountOut = ONE;
    } catch {
      minAmountOut = ONE;
    }
  }

  const basePayload = {
    chainId: ROBINHOOD_CHAIN_ID,
    contractAddress: HARDSTOP_VAULT_ADDRESS,
    contractExplorerUrl: `${BLOCKSCOUT_URL}/address/${HARDSTOP_VAULT_ADDRESS}`,
    evalOwner: overview.evalOwner,
    usingDemoVault: overview.usingDemoVault,
    blockNumber: overview.blockNumber,
    intent: {
      tokenOutSymbol: cleanSymbol,
      tokenOutAddress: tokenOut,
      tokenInSymbol,
      tokenInAddress: tokenIn,
      amountUsd,
      amountInRaw: amountIn.toString(),
      amountInFormatted,
      minAmountOutRaw: minAmountOut.toString(),
      poolFee,
      leverageX,
      slippagePct,
      reason,
    },
    policy: overview.policy,
    vaultState: {
      ethBalance: Number(formatEther(overview.ethBalanceWei)).toFixed(6),
      usdgBalance: Number(formatUnits(overview.usdgBalanceRaw, 6)).toFixed(2),
      dailySpentUsd: Number(formatUnits(overview.session.dailySpentUsdg, 6)),
      nonce: Number(overview.session.nonce),
    },
  };

  // Real eth_call against deployed HardstopVault.validateSwap on Robinhood Chain (4663)
  try {
    const result = await client.readContract({
      address: HARDSTOP_VAULT_ADDRESS,
      abi: HARDSTOP_VAULT_ABI,
      functionName: "validateSwap",
      args: [
        overview.evalOwner,
        overview.evalOwner,
        tokenIn,
        tokenOut,
        amountIn,
        minAmountOut,
        poolFee,
        leverageX,
      ],
    });

    const [validatedUsdg, validatedExpectedOut, validatedPool] =
      result as readonly [bigint, bigint, Address];

    const stockOutNum = Number(formatUnits(validatedExpectedOut, 18));
    const stockOutFormatted = Number.isFinite(stockOutNum)
      ? `${stockOutNum.toFixed(6)} ${cleanSymbol}`
      : `${formatUnits(validatedExpectedOut, 18)} ${cleanSymbol}`;

    const executeParams: ExecuteCallParams = {
      owner: overview.evalOwner,
      tokenIn,
      tokenOut,
      amountIn: amountIn.toString(),
      minAmountOut: minAmountOut.toString(),
      poolFee,
      leverageX,
    };

    const executeCalldata = encodeFunctionData({
      abi: HARDSTOP_VAULT_ABI,
      functionName: "executeGuardedSwap",
      args: [
        overview.evalOwner,
        tokenIn,
        tokenOut,
        amountIn,
        minAmountOut,
        poolFee,
        leverageX,
      ],
    });

    return {
      ...basePayload,
      verdict: "APPROVED",
      summary: `AI requested ${leverageX}x ${formatUsdg(validatedUsdg)} ${cleanSymbol} (${slippagePct}% max slippage) → HardstopVault on Robinhood Chain (4663) approved execution for ~${stockOutFormatted}.`,
      quote: {
        amountUsdgRaw: validatedUsdg.toString(),
        amountUsdFormatted: formatUsdg(validatedUsdg),
        expectedStockOutRaw: validatedExpectedOut.toString(),
        expectedStockOutFormatted: stockOutFormatted,
        poolAddress: validatedPool,
      },
      revert: null,
      executeParams,
      executeCalldata,
    };
  } catch (err) {
    const revertHex = extractRevertData(err);
    if (!revertHex) {
      throw err;
    }

    const decoded = decodeHardstopRevert(revertHex, {
      requestedSymbol: cleanSymbol,
    });

    const stockOutNum = Number(formatUnits(expectedNetOut, 18));
    const stockOutFormatted =
      expectedNetOut > ZERO && Number.isFinite(stockOutNum)
        ? `${stockOutNum.toFixed(6)} ${cleanSymbol}`
        : `0 ${cleanSymbol}`;

    return {
      ...basePayload,
      verdict: "BLOCKED",
      summary: `AI attempted ${leverageX}x $${amountUsd.toLocaleString("en-US")} ${cleanSymbol} → HardstopVault on Robinhood Chain (4663) reverted: ${decoded.plainEnglish}`,
      quote: {
        amountUsdgRaw: quotedAmountUsdg.toString(),
        amountUsdFormatted: formatUsdg(quotedAmountUsdg),
        expectedStockOutRaw: expectedNetOut.toString(),
        expectedStockOutFormatted: stockOutFormatted,
        poolAddress,
      },
      revert: decoded,
      executeParams: null,
      executeCalldata: null,
    };
  }
}
