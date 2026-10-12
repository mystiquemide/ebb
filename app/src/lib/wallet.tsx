import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createWalletClient, custom, getAddress, toHex, type Address, type EIP1193Provider, type WalletClient } from "viem";
import { CHAIN_ID, EXPLORER_BASE, RPC_URL, monad } from "./chain";

interface Eip1193 {
  request(args: { method: string; params?: unknown }): Promise<unknown>;
  on?(event: string, fn: (...args: unknown[]) => void): void;
  removeListener?(event: string, fn: (...args: unknown[]) => void): void;
}

function injected(): Eip1193 | null {
  const w = window as unknown as { ethereum?: Eip1193 };
  return w.ethereum ?? null;
}

async function switchToMonad(p: Eip1193): Promise<void> {
  try {
    await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: toHex(CHAIN_ID) }] });
  } catch (err) {
    if ((err as { code?: number }).code === 4001) throw err;
    await p.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: toHex(CHAIN_ID),
          chainName: "Monad",
          nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
          rpcUrls: [RPC_URL],
          blockExplorerUrls: [EXPLORER_BASE],
        },
      ],
    });
  }
  const current = await readChainId(p);
  if (current !== CHAIN_ID) throw new Error("The wallet is still on another network.");
}

async function readChainId(p: Eip1193): Promise<number> {
  return Number.parseInt(String(await p.request({ method: "eth_chainId" })), 16);
}

export interface WalletValue {
  hasWallet: boolean;
  address: Address | null;
  chainId: number | null;
  onMonad: boolean;
  connecting: boolean;
  connect: () => Promise<void>;
  /** Connects if needed, switches to Monad if needed, and returns a wallet client bound to the account. */
  ensureReady: () => Promise<{ wallet: WalletClient; address: Address }>;
}

const WalletContext = createContext<WalletValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const provider = useMemo(() => injected(), []);

  useEffect(() => {
    if (!provider) return;
    let alive = true;
    provider
      .request({ method: "eth_accounts" })
      .then((accounts) => {
        const list = accounts as string[];
        if (alive && list.length > 0) setAddress(getAddress(list[0]));
      })
      .catch(() => undefined);
    readChainId(provider)
      .then((id) => alive && setChainId(id))
      .catch(() => undefined);

    const onAccounts = (accounts: unknown) => {
      const list = accounts as string[];
      setAddress(list.length > 0 ? getAddress(list[0]) : null);
    };
    const onChain = (id: unknown) => setChainId(Number.parseInt(String(id), 16));
    provider.on?.("accountsChanged", onAccounts);
    provider.on?.("chainChanged", onChain);
    return () => {
      alive = false;
      provider.removeListener?.("accountsChanged", onAccounts);
      provider.removeListener?.("chainChanged", onChain);
    };
  }, [provider]);

  const connect = useCallback(async () => {
    if (!provider) throw new Error("No wallet found.");
    setConnecting(true);
    try {
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      if (accounts.length > 0) setAddress(getAddress(accounts[0]));
      setChainId(await readChainId(provider));
    } finally {
      setConnecting(false);
    }
  }, [provider]);

  const ensureReady = useCallback(async () => {
    if (!provider) throw new Error("No wallet found.");
    let current = address;
    if (!current) {
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      current = getAddress(accounts[0]);
      setAddress(current);
    }
    const id = await readChainId(provider);
    if (id !== CHAIN_ID) {
      await switchToMonad(provider);
    }
    setChainId(CHAIN_ID);
    const wallet = createWalletClient({
      account: current,
      chain: monad,
      transport: custom(provider as unknown as EIP1193Provider),
    });
    return { wallet, address: current };
  }, [provider, address]);

  const value: WalletValue = {
    hasWallet: provider !== null,
    address,
    chainId,
    onMonad: chainId === CHAIN_ID,
    connecting,
    connect,
    ensureReady,
  };

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletValue {
  const v = useContext(WalletContext);
  if (!v) throw new Error("useWallet must be used inside WalletProvider");
  return v;
}
