import { createPublicClient, defineChain, http } from "viem";

/** Single source for network and contract configuration. */
export const EXPLORER_BASE = "https://monadvision.com";
/** Build-time override for testing against a local fork. Production builds use the default. */
export const RPC_URL: string = import.meta.env.VITE_RPC_URL || "https://rpc.monad.xyz";
export const CHAIN_ID = 143;
export const VAULT_ADDRESS = "0xBa6A4b8dc5e1Fd9051B18651291fC9D91bE4a0ba" as const;
export const VAULT_DEPLOY_BLOCK = 112698949n;
export const KURU_BOOK = "0x065C9d28E428A0db40191a54d33d5b7c71a9C394" as const;
export const USDC_ADDRESS = "0x754704Bc059F8C67012fEd69BC8A327a5aafb603" as const;

/** External references shown in the footer and on How it works. */
export const GITHUB_URL = "https://github.com/mystiquemide/monad-hack";
export const TOKENOMICS_URL = "https://www.monad.xyz/announcements/mon-tokenomics-overview";
export const METAMASK_URL = "https://metamask.io/download/";
export const RABBY_URL = "https://rabby.io/";
export const MONAD_SITE_URL = "https://www.monad.xyz";
export const KURU_SITE_URL = "https://kuru.io";
export const USDC_INFO_URL = "https://www.circle.com/usdc";

/** Kuru minimum order size and the vault's size precision. Values match EbbVault. */
export const MIN_SLICE_WEI = 200n * 10n ** 18n;
export const SIZE_UNIT_WEI = 10n ** 8n;
/** Price scale used by bestBidAsk and the order's limit price (USDC per MON, 1e18). */
export const PRICE_SCALE_E18 = 10n ** 18n;
export const MAX_UINT96 = 2n ** 96n - 1n;
export const MAX_UINT64 = 2n ** 64n - 1n;
/** Monad wallets must keep about this much MON. */
export const RESERVE_WEI = 10n * 10n ** 18n;
/** Gas limit for executeSlice. Monad charges the full limit. */
export const EXECUTE_GAS = 1_300_000n;
/** Blocks per getLogs request. */
export const LOG_CHUNK_BLOCKS = 10_000n;
/**
 * Smallest range to retry before giving up. Monad's RPC caps eth_getLogs at 100 blocks, so this
 * must sit below that cap or a retry loop can stop above a range the RPC would accept.
 */
export const LOG_MIN_CHUNK_BLOCKS = 50n;
export const POLL_MS = 3_000;

export const monad = defineChain({
  id: CHAIN_ID,
  name: "Monad",
  nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: { default: { name: "MonadVision", url: EXPLORER_BASE } },
});

export const publicClient = createPublicClient({
  chain: monad,
  transport: http(RPC_URL),
});

export function txUrl(hash: string): string {
  return `${EXPLORER_BASE}/tx/${hash}`;
}

export function addressUrl(address: string): string {
  return `${EXPLORER_BASE}/address/${address}`;
}
