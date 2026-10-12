import { decodeEventLog, pad, toHex, type Address, type Hash, type Hex } from "viem";
import { ebbVaultAbi } from "../abi/ebbVault";
import { kuruBookAbi } from "../abi/kuru";
import {
  KURU_BOOK,
  LOG_CHUNK_BLOCKS,
  LOG_MIN_CHUNK_BLOCKS,
  VAULT_ADDRESS,
  VAULT_DEPLOY_BLOCK,
  publicClient,
} from "./chain";

interface RawLog {
  data: Hex;
  topics: Hex[];
  blockNumber: Hex;
  logIndex: Hex;
  transactionHash: Hash;
}

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export interface OrderView {
  owner: Address;
  totalSize: bigint;
  remaining: bigint;
  sliceSize: bigint;
  /** The contract's name for the limit price (USDC per MON, 1e18). Never shown as "floor". */
  floorPrice: bigint;
  proceeds: bigint;
  sold: bigint;
  received: bigint;
  interval: bigint;
  nextExecAt: bigint;
  slicesDone: number;
  slicesSkipped: number;
  active: boolean;
}

export interface CreatedEvent {
  kind: "created";
  blockNumber: bigint;
  logIndex: number;
  txHash: Hash;
}

export interface FillEvent {
  kind: "filled";
  blockNumber: bigint;
  logIndex: number;
  txHash: Hash;
  monSold: bigint;
  usdcReceived: bigint;
  avgPriceE18: bigint;
  remaining: bigint;
}

export interface SkipEvent {
  kind: "skipped";
  blockNumber: bigint;
  logIndex: number;
  txHash: Hash;
  reasonCode: number;
}

export interface CancelEvent {
  kind: "cancelled";
  blockNumber: bigint;
  logIndex: number;
  txHash: Hash;
  monReturned: bigint;
  usdcReturned: bigint;
}

export type OrderEvent = CreatedEvent | FillEvent | SkipEvent | CancelEvent;

export interface BestBidAsk {
  bid: bigint;
  ask: bigint;
}

/** Reads bestBidAsk. Pass a block number to read the book as it was at that block. */
export async function readBestBidAsk(blockNumber?: bigint): Promise<BestBidAsk> {
  const [bid, ask] = await publicClient.readContract({
    address: KURU_BOOK,
    abi: kuruBookAbi,
    functionName: "bestBidAsk",
    blockNumber,
  });
  return { bid, ask };
}

export async function readOrder(id: bigint): Promise<OrderView> {
  const o = await publicClient.readContract({
    address: VAULT_ADDRESS,
    abi: ebbVaultAbi,
    functionName: "getOrder",
    args: [id],
  });
  return {
    owner: o.owner,
    totalSize: o.totalSize,
    remaining: o.remaining,
    sliceSize: o.sliceSize,
    floorPrice: o.floorPrice,
    proceeds: o.proceeds,
    sold: o.sold,
    received: o.received,
    interval: o.interval,
    nextExecAt: o.nextExecAt,
    slicesDone: Number(o.slicesDone),
    slicesSkipped: Number(o.slicesSkipped),
    active: o.active,
  };
}

export async function readOrderIds(owner: Address): Promise<bigint[]> {
  const ids = await publicClient.readContract({
    address: VAULT_ADDRESS,
    abi: ebbVaultAbi,
    functionName: "getOrdersOf",
    args: [owner],
  });
  return [...ids];
}

export interface ChainHead {
  number: bigint;
  timestamp: number;
}

export async function readHead(): Promise<ChainHead> {
  const b = await publicClient.getBlock({ blockTag: "latest" });
  return { number: b.number ?? 0n, timestamp: Number(b.timestamp) };
}

interface EventCache {
  scannedTo: bigint;
  events: OrderEvent[];
}

const eventCache = new Map<string, EventCache>();
const inFlight = new Map<string, Promise<OrderEvent[]>>();

/**
 * Returns the creation, fill, skip and cancel events for one order, in chain order.
 * The first call walks back from the head to the order's creation; later calls
 * only scan new blocks. Chunk size adapts to the RPC's range limit.
 */
export function readOrderEvents(id: bigint): Promise<OrderEvent[]> {
  const key = id.toString();
  const pending = inFlight.get(key);
  if (pending) return pending;
  const run = scanOrderEvents(id, key).finally(() => inFlight.delete(key));
  inFlight.set(key, run);
  return run;
}

/** Blocks per eth_getLogs request. Starts large and shrinks to whatever the RPC allows. */
let logRange = LOG_CHUNK_BLOCKS;
const LOG_CONCURRENCY = 8;

function rangeLimitFrom(err: unknown): number | null {
  const e = (err ?? {}) as { details?: string; message?: string; cause?: { message?: string } };
  const text = `${e.details ?? ""} ${e.message ?? ""} ${e.cause?.message ?? ""}`;
  const m = /limited to a (\d+) range/i.exec(text);
  return m ? Number(m[1]) : null;
}

async function fetchLogs(idTopic: Hex, from: bigint, to: bigint): Promise<RawLog[]> {
  const out: RawLog[] = [];
  let start = from;
  while (start <= to) {
    const end = start + logRange - 1n < to ? start + logRange - 1n : to;
    try {
      const logs = (await publicClient.request({
        method: "eth_getLogs",
        params: [
          {
            address: VAULT_ADDRESS,
            topics: [null, idTopic],
            fromBlock: toHex(start),
            toBlock: toHex(end),
          },
        ],
      })) as RawLog[];
      out.push(...logs);
      start = end + 1n;
    } catch (err) {
      const limit = rangeLimitFrom(err);
      if (limit !== null && limit >= 1 && BigInt(limit) < logRange) {
        logRange = BigInt(limit);
        continue;
      }
      if (logRange <= LOG_MIN_CHUNK_BLOCKS && limit === null) throw err;
      if (limit === null) {
        logRange = logRange / 2n;
        continue;
      }
      throw err;
    }
  }
  return out;
}

function decodeInto(entry: EventCache, logs: RawLog[]): boolean {
  let created = false;
  for (const log of logs) {
    const decoded = decodeEventLog({
      abi: ebbVaultAbi,
      data: log.data,
      topics: log.topics as [Hex, ...Hex[]],
    });
    const base = {
      blockNumber: BigInt(log.blockNumber),
      logIndex: Number(log.logIndex),
      txHash: log.transactionHash,
    };
    if (decoded.eventName === "OrderCreated") {
      created = true;
      entry.events.push({ kind: "created", ...base });
    } else if (decoded.eventName === "SliceFilled") {
      entry.events.push({
        kind: "filled",
        ...base,
        monSold: decoded.args.monSold,
        usdcReceived: decoded.args.usdcReceived,
        avgPriceE18: decoded.args.avgPriceE18,
        remaining: decoded.args.remaining,
      });
    } else if (decoded.eventName === "SliceSkipped") {
      entry.events.push({ kind: "skipped", ...base, reasonCode: decoded.args.reasonCode });
    } else if (decoded.eventName === "OrderCancelled") {
      entry.events.push({
        kind: "cancelled",
        ...base,
        monReturned: decoded.args.monReturned,
        usdcReturned: decoded.args.usdcReturned,
      });
    }
  }
  return created;
}

/** Fetches up to LOG_CONCURRENCY consecutive ranges covering [from, to] in parallel. */
async function fetchRound(idTopic: Hex, from: bigint, to: bigint): Promise<RawLog[]> {
  const ranges: Array<[bigint, bigint]> = [];
  let cursor = from;
  for (let k = 0; k < LOG_CONCURRENCY && cursor <= to; k++) {
    const end = cursor + logRange - 1n < to ? cursor + logRange - 1n : to;
    ranges.push([cursor, end]);
    cursor = end + 1n;
  }
  return (await Promise.all(ranges.map(([a, b]) => fetchLogs(idTopic, a, b)))).flat();
}

async function scanOrderEvents(id: bigint, key: string): Promise<OrderEvent[]> {
  const latest = await publicClient.getBlockNumber();
  const idTopic = pad(toHex(id), { size: 32 });
  let entry = eventCache.get(key);

  if (!entry) {
    // First load: walk backwards from the head until the order's OrderCreated log,
    // so a recent order costs a few requests instead of a scan from the deploy block.
    entry = { scannedTo: latest, events: [] };
    let to = latest;
    while (to >= VAULT_DEPLOY_BLOCK) {
      const span = logRange * BigInt(LOG_CONCURRENCY);
      const from = to - span + 1n > VAULT_DEPLOY_BLOCK ? to - span + 1n : VAULT_DEPLOY_BLOCK;
      const logs = await fetchRound(idTopic, from, to);
      if (decodeInto(entry, logs)) break;
      to = from - 1n;
    }
    eventCache.set(key, entry);
  } else {
    while (entry.scannedTo < latest) {
      const from = entry.scannedTo + 1n;
      const span = logRange * BigInt(LOG_CONCURRENCY);
      const to = from + span - 1n < latest ? from + span - 1n : latest;
      decodeInto(entry, await fetchRound(idTopic, from, to));
      entry.scannedTo = to;
    }
  }

  entry.events.sort((a, b) =>
    a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1,
  );
  return [...entry.events];
}
