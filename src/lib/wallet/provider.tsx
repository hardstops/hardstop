"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createWalletClient,
  custom,
  formatUnits,
  parseEther,
  parseUnits,
  type Address,
  type EIP1193Provider,
  type Hex,
  type WalletClient,
} from "viem";
import { ArrowUpRight, Shield, Wallet, X } from "lucide-react";
import {
  BLOCKSCOUT_URL,
  createRobinhoodPublicClient,
  ERC20_ABI,
  formatTokenAddressShort,
  HARDSTOP_DEMO_OWNER,
  HARDSTOP_VAULT_ABI,
  HARDSTOP_VAULT_ADDRESS,
  ROBINHOOD_CHAIN_HEX,
  ROBINHOOD_CHAIN_ID,
  ROBINHOOD_DEFAULT_RPC,
  robinhoodMainnet,
  serializePolicy,
  USDG_ADDRESS,
  type OnChainPolicy,
  type OnChainSessionState,
  type SerializedOnChainPolicy,
} from "@/lib/contracts/hardstopVault";

interface EIP6963ProviderInfo {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
}

interface EIP6963ProviderDetail {
  info: EIP6963ProviderInfo;
  provider: EIP1193Provider;
}

export interface VaultStateSnapshot {
  owner: Address;
  isDemoVault: boolean;
  ethBalanceWei: bigint;
  usdgBalanceRaw: bigint;
  policy: SerializedOnChainPolicy;
  session: {
    dailySpentUsd: number;
    realizedDailyLossUsd: number;
    sessionStartTime: number;
    nonce: number;
  };
}

export interface ExecuteSwapParams {
  owner: Address;
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  minAmountOut: bigint;
  poolFee: number;
  leverageX: number;
}

interface WalletContextValue {
  address: Address | null;
  chainId: number | null;
  isConnected: boolean;
  isWrongChain: boolean;
  isConnecting: boolean;
  walletError: string | null;
  discoveredWallets: EIP6963ProviderDetail[];
  walletEthWei: bigint;
  walletUsdgRaw: bigint;
  userVault: VaultStateSnapshot | null;
  demoVault: VaultStateSnapshot | null;
  activeVault: VaultStateSnapshot | null;
  refreshingVault: boolean;
  openConnectModal: () => void;
  closeConnectModal: () => void;
  connectWithProvider: (provider: EIP1193Provider, label?: string) => Promise<void>;
  disconnect: () => void;
  switchToRobinhoodChain: () => Promise<boolean>;
  refreshOnChainState: () => Promise<void>;
  writeSetPolicy: (args: {
    maxTradeUsd: number;
    maxDailySpendUsd: number;
    maxDailyLossPct: number;
    maxSlippagePct: number;
    maxLeverageX: number;
    allowedTokenAddresses: Address[];
    agentOperator: Address;
  }) => Promise<Hex>;
  writeTripHardstop: () => Promise<Hex>;
  writeUnlockHardstop: () => Promise<Hex>;
  writeDepositEth: (ethAmount: string) => Promise<Hex>;
  writeWithdrawEth: (weiAmount: bigint) => Promise<Hex>;
  writeDepositUsdg: (usdgAmount: string) => Promise<Hex>;
  writeWithdrawUsdg: (rawUsdgAmount: bigint) => Promise<Hex>;
  writeExecuteGuardedSwap: (params: ExecuteSwapParams) => Promise<Hex>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

async function readVaultSnapshot(
  owner: Address,
  isDemoVault: boolean
): Promise<VaultStateSnapshot> {
  const client = createRobinhoodPublicClient();
  const [ethBal, usdgBal, policyRaw, allowedRaw, sessionRaw] =
    await Promise.all([
      client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "ethBalance",
        args: [owner],
      }),
      client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "usdgBalance",
        args: [owner],
      }),
      client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "getPolicy",
        args: [owner],
      }),
      client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "getAllowedTokens",
        args: [owner],
      }),
      client.readContract({
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "getSessionState",
        args: [owner],
      }),
    ]);

  const policy = policyRaw as unknown as OnChainPolicy;
  const session = sessionRaw as unknown as OnChainSessionState;
  const allowed = allowedRaw as readonly Address[];

  return {
    owner,
    isDemoVault,
    ethBalanceWei: ethBal as bigint,
    usdgBalanceRaw: usdgBal as bigint,
    policy: serializePolicy(policy, allowed),
    session: {
      dailySpentUsd: Number(formatUnits(session.dailySpentUsdg, 6)),
      realizedDailyLossUsd: Number(formatUnits(session.realizedDailyLossUsdg, 6)),
      sessionStartTime: Number(session.sessionStartTime),
      nonce: Number(session.nonce),
    },
  };
}

function getInjectedProvider(): EIP1193Provider | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: EIP1193Provider }).ethereum;
  return eth ?? null;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [discoveredWallets, setDiscoveredWallets] = useState<
    EIP6963ProviderDetail[]
  >([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [address, setAddress] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [walletEthWei, setWalletEthWei] = useState<bigint>(BigInt(0));
  const [walletUsdgRaw, setWalletUsdgRaw] = useState<bigint>(BigInt(0));
  const [userVault, setUserVault] = useState<VaultStateSnapshot | null>(null);
  const [demoVault, setDemoVault] = useState<VaultStateSnapshot | null>(null);
  const [refreshingVault, setRefreshingVault] = useState(false);

  const providerRef = useRef<EIP1193Provider | null>(null);

  // EIP-6963 multi-wallet discovery
  useEffect(() => {
    if (typeof window === "undefined") return;

    const map = new Map<string, EIP6963ProviderDetail>();

    const onAnnounce = (event: Event) => {
      const customEvent = event as CustomEvent<EIP6963ProviderDetail>;
      const detail = customEvent.detail;
      if (!detail?.info?.uuid || !detail?.provider) return;
      map.set(detail.info.uuid, detail);
      setDiscoveredWallets(Array.from(map.values()));
    };

    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));

    return () => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
    };
  }, []);

  const refreshOnChainState = useCallback(async () => {
    setRefreshingVault(true);
    try {
      const client = createRobinhoodPublicClient();

      const demoPromise = readVaultSnapshot(HARDSTOP_DEMO_OWNER, true).catch(
        () => null
      );

      if (address) {
        const [demoSnap, userSnap, ethBal, usdgBal] = await Promise.all([
          demoPromise,
          readVaultSnapshot(address, false).catch(() => null),
          client.getBalance({ address }).catch(() => BigInt(0)),
          client
            .readContract({
              address: USDG_ADDRESS,
              abi: ERC20_ABI,
              functionName: "balanceOf",
              args: [address],
            })
            .catch(() => BigInt(0)),
        ]);
        if (demoSnap) setDemoVault(demoSnap);
        if (userSnap) setUserVault(userSnap);
        setWalletEthWei(ethBal as bigint);
        setWalletUsdgRaw(usdgBal as bigint);
      } else {
        const demoSnap = await demoPromise;
        if (demoSnap) setDemoVault(demoSnap);
        setUserVault(null);
        setWalletEthWei(BigInt(0));
        setWalletUsdgRaw(BigInt(0));
      }
    } finally {
      setRefreshingVault(false);
    }
  }, [address]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshOnChainState();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshOnChainState]);

  const attachProviderListeners = useCallback((provider: EIP1193Provider) => {
    const p = provider as EIP1193Provider & {
      on?: (event: string, cb: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
    };
    if (!p.on) return;

    const handleAccounts = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? (accounts as string[]) : [];
      if (list.length === 0) {
        setAddress(null);
      } else {
        setAddress(list[0] as Address);
      }
    };

    const handleChain = (hexChainId: unknown) => {
      if (typeof hexChainId === "string") {
        setChainId(Number.parseInt(hexChainId, 16));
      }
    };

    p.on("accountsChanged", handleAccounts);
    p.on("chainChanged", handleChain);
  }, []);

  const switchToRobinhoodChain = useCallback(async (): Promise<boolean> => {
    const provider = providerRef.current ?? getInjectedProvider();
    if (!provider) {
      setWalletError("No wallet provider connected.");
      return false;
    }

    try {
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: ROBINHOOD_CHAIN_HEX }],
      });
      setChainId(ROBINHOOD_CHAIN_ID);
      setWalletError(null);
      return true;
    } catch (err) {
      const code = (err as { code?: number })?.code;
      // 4902 = chain not added to wallet yet
      if (code === 4902 || String(err).includes("4902") || String(err).toLowerCase().includes("unrecognized chain")) {
        try {
          await provider.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: ROBINHOOD_CHAIN_HEX,
                chainName: "Robinhood Chain",
                rpcUrls: [ROBINHOOD_DEFAULT_RPC],
                blockExplorerUrls: [BLOCKSCOUT_URL],
                nativeCurrency: {
                  name: "Ether",
                  symbol: "ETH",
                  decimals: 18,
                },
              },
            ],
          });
          setChainId(ROBINHOOD_CHAIN_ID);
          setWalletError(null);
          return true;
        } catch (addErr) {
          setWalletError(
            addErr instanceof Error
              ? addErr.message
              : "Failed to add Robinhood Chain (4663)."
          );
          return false;
        }
      }
      setWalletError(
        err instanceof Error
          ? err.message
          : "Failed to switch to Robinhood Chain (4663)."
      );
      return false;
    }
  }, []);

  const connectWithProvider = useCallback(
    async (provider: EIP1193Provider) => {
      setIsConnecting(true);
      setWalletError(null);
      try {
        const accounts = (await provider.request({
          method: "eth_requestAccounts",
        })) as string[];

        if (!accounts || accounts.length === 0) {
          throw new Error("Wallet returned no accounts.");
        }

        const chainHex = (await provider.request({
          method: "eth_chainId",
        })) as string;
        const parsedChain = Number.parseInt(chainHex, 16);

        providerRef.current = provider;
        attachProviderListeners(provider);
        setAddress(accounts[0] as Address);
        setChainId(parsedChain);
        setModalOpen(false);

        if (parsedChain !== ROBINHOOD_CHAIN_ID) {
          await switchToRobinhoodChain();
        }
      } catch (err) {
        setWalletError(
          err instanceof Error ? err.message : "Wallet connection rejected."
        );
      } finally {
        setIsConnecting(false);
      }
    },
    [attachProviderListeners, switchToRobinhoodChain]
  );

  const disconnect = useCallback(() => {
    providerRef.current = null;
    setAddress(null);
    setChainId(null);
    setWalletError(null);
    setUserVault(null);
    setWalletEthWei(BigInt(0));
    setWalletUsdgRaw(BigInt(0));
  }, []);

  const getReadyWalletClient = useCallback(async (): Promise<{
    walletClient: WalletClient;
    account: Address;
  }> => {
    const provider = providerRef.current ?? getInjectedProvider();
    if (!provider || !address) {
      throw new Error("Connect your wallet first.");
    }

    if (chainId !== ROBINHOOD_CHAIN_ID) {
      const switched = await switchToRobinhoodChain();
      if (!switched) {
        throw new Error("Please switch your wallet to Robinhood Chain (4663).");
      }
    }

    const walletClient = createWalletClient({
      account: address,
      chain: robinhoodMainnet,
      transport: custom(provider),
    });

    return { walletClient, account: address };
  }, [address, chainId, switchToRobinhoodChain]);

  const waitAndRefresh = useCallback(
    async (hash: Hex): Promise<Hex> => {
      const publicClient = createRobinhoodPublicClient();
      await publicClient.waitForTransactionReceipt({ hash });
      await refreshOnChainState();
      return hash;
    },
    [refreshOnChainState]
  );

  const writeSetPolicy = useCallback(
    async (args: {
      maxTradeUsd: number;
      maxDailySpendUsd: number;
      maxDailyLossPct: number;
      maxSlippagePct: number;
      maxLeverageX: number;
      allowedTokenAddresses: Address[];
      agentOperator: Address;
    }): Promise<Hex> => {
      const { walletClient, account } = await getReadyWalletClient();
      const maxTradeUsdg = parseUnits(String(Math.round(args.maxTradeUsd)), 6);
      const maxDailyUsdg = parseUnits(
        String(Math.round(args.maxDailySpendUsd)),
        6
      );
      const hash = await walletClient.writeContract({
        account,
        chain: robinhoodMainnet,
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "setPolicy",
        args: [
          maxTradeUsdg,
          maxDailyUsdg,
          args.maxDailyLossPct,
          args.maxSlippagePct,
          args.maxLeverageX,
          args.allowedTokenAddresses,
          args.agentOperator,
        ],
      });
      return waitAndRefresh(hash);
    },
    [getReadyWalletClient, waitAndRefresh]
  );

  const writeTripHardstop = useCallback(async (): Promise<Hex> => {
    const { walletClient, account } = await getReadyWalletClient();
    const hash = await walletClient.writeContract({
      account,
      chain: robinhoodMainnet,
      address: HARDSTOP_VAULT_ADDRESS,
      abi: HARDSTOP_VAULT_ABI,
      functionName: "tripHardstop",
      args: [],
    });
    return waitAndRefresh(hash);
  }, [getReadyWalletClient, waitAndRefresh]);

  const writeUnlockHardstop = useCallback(async (): Promise<Hex> => {
    const { walletClient, account } = await getReadyWalletClient();
    const hash = await walletClient.writeContract({
      account,
      chain: robinhoodMainnet,
      address: HARDSTOP_VAULT_ADDRESS,
      abi: HARDSTOP_VAULT_ABI,
      functionName: "unlockHardstop",
      args: [],
    });
    return waitAndRefresh(hash);
  }, [getReadyWalletClient, waitAndRefresh]);

  const writeDepositEth = useCallback(
    async (ethAmount: string): Promise<Hex> => {
      const { walletClient, account } = await getReadyWalletClient();
      const value = parseEther(ethAmount);
      if (value <= BigInt(0)) throw new Error("Enter an ETH amount greater than 0.");
      const hash = await walletClient.writeContract({
        account,
        chain: robinhoodMainnet,
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "depositEth",
        args: [],
        value,
      });
      return waitAndRefresh(hash);
    },
    [getReadyWalletClient, waitAndRefresh]
  );

  const writeWithdrawEth = useCallback(
    async (weiAmount: bigint): Promise<Hex> => {
      const { walletClient, account } = await getReadyWalletClient();
      if (weiAmount <= BigInt(0)) throw new Error("Withdrawal amount must be > 0.");
      const hash = await walletClient.writeContract({
        account,
        chain: robinhoodMainnet,
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "withdrawEth",
        args: [weiAmount],
      });
      return waitAndRefresh(hash);
    },
    [getReadyWalletClient, waitAndRefresh]
  );

  const writeDepositUsdg = useCallback(
    async (usdgAmount: string): Promise<Hex> => {
      const { walletClient, account } = await getReadyWalletClient();
      const amount = parseUnits(usdgAmount, 6);
      if (amount <= BigInt(0)) throw new Error("Enter a USDG amount greater than 0.");

      const publicClient = createRobinhoodPublicClient();
      const currentAllowance = (await publicClient.readContract({
        address: USDG_ADDRESS,
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [account, HARDSTOP_VAULT_ADDRESS],
      })) as bigint;

      if (currentAllowance < amount) {
        const approveHash = await walletClient.writeContract({
          account,
          chain: robinhoodMainnet,
          address: USDG_ADDRESS,
          abi: ERC20_ABI,
          functionName: "approve",
          args: [HARDSTOP_VAULT_ADDRESS, amount],
        });
        await publicClient.waitForTransactionReceipt({ hash: approveHash });
      }

      const hash = await walletClient.writeContract({
        account,
        chain: robinhoodMainnet,
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "depositUsdg",
        args: [amount],
      });
      return waitAndRefresh(hash);
    },
    [getReadyWalletClient, waitAndRefresh]
  );

  const writeWithdrawUsdg = useCallback(
    async (rawUsdgAmount: bigint): Promise<Hex> => {
      const { walletClient, account } = await getReadyWalletClient();
      if (rawUsdgAmount <= BigInt(0)) throw new Error("Withdrawal amount must be > 0.");
      const hash = await walletClient.writeContract({
        account,
        chain: robinhoodMainnet,
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "withdrawUsdg",
        args: [rawUsdgAmount],
      });
      return waitAndRefresh(hash);
    },
    [getReadyWalletClient, waitAndRefresh]
  );

  const writeExecuteGuardedSwap = useCallback(
    async (params: ExecuteSwapParams): Promise<Hex> => {
      const { walletClient, account } = await getReadyWalletClient();
      const hash = await walletClient.writeContract({
        account,
        chain: robinhoodMainnet,
        address: HARDSTOP_VAULT_ADDRESS,
        abi: HARDSTOP_VAULT_ABI,
        functionName: "executeGuardedSwap",
        args: [
          params.owner,
          params.tokenIn,
          params.tokenOut,
          params.amountIn,
          params.minAmountOut,
          params.poolFee,
          params.leverageX,
        ],
      });
      return waitAndRefresh(hash);
    },
    [getReadyWalletClient, waitAndRefresh]
  );

  const activeVault = useMemo(() => {
    if (userVault?.policy.configured) return userVault;
    return demoVault;
  }, [userVault, demoVault]);

  const value: WalletContextValue = {
    address,
    chainId,
    isConnected: Boolean(address),
    isWrongChain: Boolean(address && chainId !== null && chainId !== ROBINHOOD_CHAIN_ID),
    isConnecting,
    walletError,
    discoveredWallets,
    walletEthWei,
    walletUsdgRaw,
    userVault,
    demoVault,
    activeVault,
    refreshingVault,
    openConnectModal: () => {
      setWalletError(null);
      setModalOpen(true);
    },
    closeConnectModal: () => setModalOpen(false),
    connectWithProvider,
    disconnect,
    switchToRobinhoodChain,
    refreshOnChainState,
    writeSetPolicy,
    writeTripHardstop,
    writeUnlockHardstop,
    writeDepositEth,
    writeWithdrawEth,
    writeDepositUsdg,
    writeWithdrawUsdg,
    writeExecuteGuardedSwap,
  };

  const injectedFallback = typeof window !== "undefined" ? getInjectedProvider() : null;

  return (
    <WalletContext.Provider value={value}>
      {children}

      {/* Brutalist EIP-6963 / EIP-1193 Connect Wallet Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Connect Wallet to Robinhood Chain 4663"
        >
          <div
            onClick={() => setModalOpen(false)}
            className="absolute inset-0 bg-[#141517]/70 backdrop-blur-[2px]"
          />

          <div className="relative z-10 w-full max-w-[440px] border border-[var(--rule-dark)] bg-[var(--bg-bunker)] text-[var(--ink-bunker)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--rule-dark)] px-5 py-4">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em]">
                <Wallet className="h-3.5 w-3.5 text-[var(--signal-red)]" />
                <span className="font-semibold">CONNECT WALLET · CHAIN 4663</span>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close wallet modal"
                className="border border-[var(--rule-dark)] p-1 text-[var(--ink-bunker-muted)] hover:border-[var(--signal-red)] hover:text-[var(--signal-red)] cursor-pointer transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {address ? (
                <div className="space-y-3">
                  <div className="border border-[var(--rule-dark)] bg-[var(--bg-bunker-elevated)] p-3.5 font-mono text-[12px]">
                    <div className="text-[10px] uppercase text-[var(--ink-bunker-muted)]">
                      CONNECTED SIGNER
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--ink-bunker)]">
                        {formatTokenAddressShort(address)}
                      </span>
                      <a
                        href={`${BLOCKSCOUT_URL}/address/${address}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10.5px] text-[var(--signal-emerald)] hover:underline"
                      >
                        Blockscout
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="mt-2 pt-2 border-t border-[var(--rule-dark)] flex items-center justify-between text-[11px] text-[var(--ink-bunker-muted)]">
                      <span>Network</span>
                      <span
                        className={
                          chainId === ROBINHOOD_CHAIN_ID
                            ? "text-[var(--signal-emerald)] font-semibold"
                            : "text-[var(--signal-amber)] font-semibold"
                        }
                      >
                        {chainId === ROBINHOOD_CHAIN_ID
                          ? "Robinhood Chain (4663)"
                          : `Chain ${chainId ?? "Unknown"}`}
                      </span>
                    </div>
                  </div>

                  {chainId !== ROBINHOOD_CHAIN_ID && (
                    <button
                      type="button"
                      onClick={() => void switchToRobinhoodChain()}
                      className="w-full border border-[var(--signal-amber)] bg-[var(--signal-amber)] px-4 py-2.5 font-mono text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#141517] hover:opacity-90 cursor-pointer"
                    >
                      Switch / Add Robinhood Chain (4663)
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      disconnect();
                      setModalOpen(false);
                    }}
                    className="w-full border border-[var(--rule-dark)] bg-transparent px-4 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-bunker-muted)] hover:border-[var(--signal-red)] hover:text-[var(--signal-red)] cursor-pointer transition-colors"
                  >
                    Disconnect Wallet
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-[13px] leading-[1.45] text-[var(--ink-bunker-muted)]">
                    Connect an EVM wallet to configure your own HardstopVault policy, deposit ETH or USDG, and execute live guarded swaps on Robinhood Chain (4663).
                  </p>

                  <div className="space-y-2">
                    {discoveredWallets.map((detail) => (
                      <button
                        key={detail.info.uuid}
                        type="button"
                        disabled={isConnecting}
                        onClick={() => void connectWithProvider(detail.provider)}
                        className="flex w-full items-center justify-between border border-[var(--rule-dark)] bg-[var(--bg-bunker-elevated)] px-4 py-3 text-left hover:border-[var(--signal-red)] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <div className="flex items-center gap-3">
                          {detail.info.icon ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={detail.info.icon}
                              alt=""
                              className="h-6 w-6 object-contain"
                            />
                          ) : (
                            <Wallet className="h-5 w-5 text-[var(--signal-red)]" />
                          )}
                          <span className="font-sans text-[14px] font-semibold text-[var(--ink-bunker)]">
                            {detail.info.name}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] uppercase text-[var(--ink-bunker-muted)]">
                          EIP-6963
                        </span>
                      </button>
                    ))}

                    {discoveredWallets.length === 0 && injectedFallback && (
                      <button
                        type="button"
                        disabled={isConnecting}
                        onClick={() => void connectWithProvider(injectedFallback)}
                        className="flex w-full items-center justify-between border border-[var(--rule-dark)] bg-[var(--bg-bunker-elevated)] px-4 py-3 text-left hover:border-[var(--signal-red)] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <div className="flex items-center gap-3">
                          <Wallet className="h-5 w-5 text-[var(--signal-red)]" />
                          <span className="font-sans text-[14px] font-semibold text-[var(--ink-bunker)]">
                            Browser Wallet (Injected)
                          </span>
                        </div>
                        <span className="font-mono text-[10px] uppercase text-[var(--ink-bunker-muted)]">
                          EIP-1193
                        </span>
                      </button>
                    )}

                    {discoveredWallets.length === 0 && !injectedFallback && (
                      <div className="border border-[var(--rule-dark)] bg-[var(--bg-bunker-elevated)] p-4 font-mono text-[11.5px] text-[var(--ink-bunker-muted)]">
                        No browser wallet extension detected (Robinhood Wallet, Rabby, MetaMask, or Coinbase Wallet). You can still test the live AI trader against our funded public demo vault on Robinhood Chain (4663) with zero wallet.
                      </div>
                    )}
                  </div>

                  {walletError && (
                    <div className="border border-[var(--signal-red)]/50 bg-[var(--signal-red)]/12 px-3 py-2 font-mono text-[11px] text-[var(--signal-red)]">
                      {walletError}
                    </div>
                  )}

                  <div className="flex items-center gap-2 border-t border-[var(--rule-dark)] pt-3 font-mono text-[10px] text-[var(--ink-bunker-muted)]">
                    <Shield className="h-3.5 w-3.5 text-[var(--signal-emerald)] shrink-0" />
                    <span>Non-custodial vault · 100% instant owner withdrawal · Chain 4663</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used inside WalletProvider");
  }
  return ctx;
}
