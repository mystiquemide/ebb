import type { Hex } from "viem";
import { kuruBookAbi } from "../abi/kuru";
import { KURU_BOOK, SIZE_UNIT_WEI, publicClient } from "./chain";

/**
 * Kuru book units, checked against bestBidAsk: price is in 1e-8 USDC per MON (bestBidAsk is 1e18,
 * so one book unit is 1e10 in e18). Size is in 1e10 units per MON (one unit is 1e8 wei).
 */
const PRICE_TO_E18 = 10n ** 10n;
const USDC_PER_UNIT_DIVISOR = 10n ** 12n;

export interface BookLevel {
  priceE8: bigint;
  sizeUnits: bigint;
}

export interface L2Book {
  /** Bids, best (highest) first. */
  bids: BookLevel[];
  /** Asks, best (lowest) first. */
  asks: BookLevel[];
}

export interface Market {
  /** Block every value below was read at. */
  block: bigint;
  bidE18: bigint;
  askE18: bigint;
  book: L2Book;
}

function toWords(hex: Hex): bigint[] {
  const body = hex.slice(2);
  if (body.length === 0 || body.length % 64 !== 0) throw new Error("Unexpected order book size.");
  const out: bigint[] = [];
  for (let i = 0; i < body.length; i += 64) out.push(BigInt(`0x${body.slice(i, i + 64)}`));
  return out;
}

function pairsOf(words: bigint[]): BookLevel[] {
  if (words.length % 2 !== 0) throw new Error("Unexpected order book layout.");
  const levels: BookLevel[] = [];
  for (let i = 0; i < words.length; i += 2) {
    const priceE8 = words[i];
    const sizeUnits = words[i + 1];
    if (priceE8 > 0n && sizeUnits > 0n) levels.push({ priceE8, sizeUnits });
  }
  return levels;
}

/** Decodes the raw getL2Book payload. Throws if the layout or the level ordering is not what we expect. */
export function decodeL2Book(data: Hex): L2Book {
  const words = toWords(data);
  // words[0] is the block word. The rest is bids, a zero separator, then asks.
  const payload = words.slice(1);
  const sep = payload.indexOf(0n);
  if (sep < 0 || sep % 2 !== 0) throw new Error("Unexpected order book layout.");
  const bids = pairsOf(payload.slice(0, sep));
  const asks = pairsOf(payload.slice(sep + 1));
  for (let i = 1; i < bids.length; i++) {
    if (bids[i].priceE8 > bids[i - 1].priceE8) throw new Error("Bids are out of order.");
  }
  for (let i = 1; i < asks.length; i++) {
    if (asks[i].priceE8 < asks[i - 1].priceE8) throw new Error("Asks are out of order.");
  }
  if (bids.length > 0 && asks.length > 0 && bids[0].priceE8 >= asks[0].priceE8) {
    throw new Error("The book is crossed.");
  }
  return { bids, asks };
}

/** Reads bestBidAsk and the L2 book at one block, so the numbers agree with each other. */
export async function readMarket(): Promise<Market> {
  const block = await publicClient.getBlockNumber();
  const [[bidE18, askE18], data] = await Promise.all([
    publicClient.readContract({ address: KURU_BOOK, abi: kuruBookAbi, functionName: "bestBidAsk", blockNumber: block }),
    publicClient.readContract({ address: KURU_BOOK, abi: kuruBookAbi, functionName: "getL2Book", blockNumber: block }),
  ]);
  return { block, bidE18, askE18, book: decodeL2Book(data) };
}

export interface SellEstimate {
  requestedWei: bigint;
  /** MON covered by the visible bids. Less than requested means the sell would not fully fill. */
  filledWei: bigint;
  /** USDC (6 decimals) the walk would receive. */
  usdc6: bigint;
  avgE18: bigint | null;
  bestBidE18: bigint | null;
  /** How far the average fill sits below the best bid, in basis points. */
  belowBidBps: number | null;
  /** Lowest bid price the walk reaches, 1e18 scale. */
  lowestE18: bigint | null;
  levels: number;
  complete: boolean;
}

/** Walks the bids for one market sell of requestedWei and reports the average fill. Estimate only. */
export function estimateMarketSell(book: L2Book, requestedWei: bigint): SellEstimate {
  let remaining = requestedWei / SIZE_UNIT_WEI;
  let filledUnits = 0n;
  let numer = 0n;
  let levels = 0;
  let lowest: bigint | null = null;
  for (const lvl of book.bids) {
    if (remaining <= 0n) break;
    const take = remaining < lvl.sizeUnits ? remaining : lvl.sizeUnits;
    filledUnits += take;
    numer += take * lvl.priceE8;
    remaining -= take;
    levels += 1;
    lowest = lvl.priceE8 * PRICE_TO_E18;
  }
  const bestBidE18 = book.bids[0] ? book.bids[0].priceE8 * PRICE_TO_E18 : null;
  const avgE18 = filledUnits > 0n ? (numer * PRICE_TO_E18) / filledUnits : null;
  const belowBidBps =
    avgE18 !== null && bestBidE18 !== null && bestBidE18 > 0n
      ? Number(((bestBidE18 - avgE18) * 10_000n) / bestBidE18)
      : null;
  return {
    requestedWei,
    filledWei: filledUnits * SIZE_UNIT_WEI,
    usdc6: numer / USDC_PER_UNIT_DIVISOR,
    avgE18,
    bestBidE18,
    belowBidBps,
    lowestE18: lowest,
    levels,
    complete: remaining === 0n,
  };
}
