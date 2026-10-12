// Ebb keeper: sends executeSlice for every EbbVault order whose slice is due.
// Anyone can run it. Losing a race to another keeper is harmless: the contract rejects early calls.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ContractFunctionRevertedError,
  WaitForTransactionReceiptTimeoutError,
  createPublicClient,
  createWalletClient,
  defineChain,
  formatUnits,
  getAddress,
  http,
  isAddress,
  parseEventLogs,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MONAD_DEPLOYMENT = path.join(HERE, "..", "contracts", "deployments", "monad.json");

// Monad charges the full gas limit, not gas used. The vault needs gasleft() >= ~1.096M
// before its Kuru call, so 1.3M is the smallest limit that reliably clears that check.
const GAS_LIMIT = 1_300_000n;
const RECEIPT_TIMEOUT_MS = 120_000;
const PENDING_EXPIRY_MS = 60_000;
const MAX_BACKOFF_MS = 30_000;

class FatalError extends Error {}

const ABI = [
  { type: "function", name: "nextOrderId", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "minSliceWei", stateMutability: "view", inputs: [], outputs: [{ type: "uint128" }] },
  {
    type: "function",
    name: "getOrder",
    stateMutability: "view",
    inputs: [{ name: "id", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "owner", type: "address" },
          { name: "totalSize", type: "uint128" },
          { name: "remaining", type: "uint128" },
          { name: "sliceSize", type: "uint128" },
          { name: "floorPrice", type: "uint128" },
          { name: "proceeds", type: "uint128" },
          { name: "sold", type: "uint128" },
          { name: "received", type: "uint128" },
          { name: "interval", type: "uint64" },
          { name: "nextExecAt", type: "uint64" },
          { name: "slicesDone", type: "uint32" },
          { name: "slicesSkipped", type: "uint32" },
          { name: "active", type: "bool" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "executeSlice",
    stateMutability: "nonpayable",
    inputs: [{ name: "id", type: "uint256" }],
    outputs: [],
  },
  {
    type: "event",
    name: "SliceFilled",
    anonymous: false,
    inputs: [
      { name: "id", type: "uint256", indexed: true },
      { name: "monSold", type: "uint128", indexed: false },
      { name: "usdcReceived", type: "uint128", indexed: false },
      { name: "avgPriceE18", type: "uint256", indexed: false },
      { name: "remaining", type: "uint128", indexed: false },
    ],
  },
  {
    type: "event",
    name: "SliceSkipped",
    anonymous: false,
    inputs: [
      { name: "id", type: "uint256", indexed: true },
      { name: "reasonCode", type: "uint8", indexed: false },
    ],
  },
  { type: "error", name: "NotOwner", inputs: [] },
  { type: "error", name: "OrderNotActive", inputs: [] },
  { type: "error", name: "SliceNotDue", inputs: [{ name: "nextExecAt", type: "uint64" }] },
  { type: "error", name: "InsufficientGas", inputs: [] },
  { type: "error", name: "Reentrancy", inputs: [] },
  { type: "error", name: "FillBelowMinOut", inputs: [] },
  { type: "error", name: "TransferFailed", inputs: [] },
];

const QUIET_REVERTS = new Set(["SliceNotDue", "OrderNotActive"]);

function log(msg) {
  console.log(`${new Date().toISOString()} ${msg}`);
}

function oneLine(err) {
  const text = err?.shortMessage || err?.message || String(err);
  return text.split("\n")[0];
}

function readDeployedVault() {
  if (!fs.existsSync(MONAD_DEPLOYMENT)) return null;
  const record = JSON.parse(fs.readFileSync(MONAD_DEPLOYMENT, "utf8"));
  return record.address;
}

function resolveVault() {
  const address = process.env.EBB_VAULT || readDeployedVault();
  if (!address) {
    throw new FatalError("EBB_VAULT is not set and ../contracts/deployments/monad.json does not exist");
  }
  if (!isAddress(address)) throw new FatalError("EBB_VAULT is not a valid address");
  return getAddress(address);
}

function loadAccount() {
  const raw = process.env.PRIVATE_KEY;
  if (!raw) throw new FatalError("PRIVATE_KEY is required");
  const key = raw.startsWith("0x") ? raw : `0x${raw}`;
  try {
    return privateKeyToAccount(key);
  } catch {
    // Do not echo the error text: it may contain the input.
    throw new FatalError("PRIVATE_KEY is not a valid 32-byte hex key");
  }
}

function parsePollMs() {
  const ms = Number(process.env.POLL_MS || 2000);
  if (!Number.isInteger(ms) || ms < 100) throw new FatalError("POLL_MS must be an integer >= 100");
  return ms;
}

// Walks the revert chain and returns the custom error name, if viem decoded one.
function revertName(err) {
  let e = err;
  while (e) {
    if (e instanceof ContractFunctionRevertedError) return e.data?.errorName ?? null;
    e = e.cause;
  }
  return null;
}

// Slice size as the contract computes it: min(sliceSize, remaining), but never leave a tail below minSlice.
function sliceAmount(order, minSliceWei) {
  const remaining = order.remaining;
  let amount = order.sliceSize < remaining ? order.sliceSize : remaining;
  if (remaining - amount < minSliceWei) amount = remaining;
  return amount;
}

function reportReceipt(ctx, id, hash, amount, receipt) {
  if (receipt.status !== "success") {
    log(`order ${id} tx ${hash} REVERTED in block ${receipt.blockNumber}`);
    return;
  }
  const vaultLogs = receipt.logs.filter((l) => getAddress(l.address) === ctx.vault);
  const events = parseEventLogs({ abi: ABI, logs: vaultLogs, eventName: ["SliceFilled", "SliceSkipped"] });
  if (events.length === 0) {
    log(`order ${id} tx ${hash} mined with no slice event`);
    return;
  }
  for (const ev of events) {
    if (ev.eventName === "SliceFilled") {
      const a = ev.args;
      const price = Number(formatUnits(a.avgPriceE18, 18)).toFixed(6);
      const left = a.remaining === 0n ? "order closed" : `${formatUnits(a.remaining, 18)} MON left`;
      log(
        `order ${a.id} FILLED  ${formatUnits(a.monSold, 18)} MON -> ${formatUnits(a.usdcReceived, 6)} USDC ` +
          `@ ${price} USDC/MON, ${left}, tx ${hash}`
      );
    } else {
      const a = ev.args;
      log(
        `order ${a.id} SKIPPED ${formatUnits(amount, 18)} MON kept in order (reason ${a.reasonCode}, ` +
          `Kuru rejected the slice), tx ${hash}`
      );
    }
  }
}

async function executeSlice(ctx, id, order, now) {
  const amount = sliceAmount(order, ctx.minSliceWei);
  if (ctx.dryRun) {
    log(`DRY_RUN order ${id} due at ${order.nextExecAt} (block ${now}), would send executeSlice for ${formatUnits(amount, 18)} MON`);
    return;
  }

  // Simulate, then send. A slice that is no longer due, or whose order closed after our read,
  // reverts here. Some nodes reject such a tx at send time instead, so both calls are classified.
  let hash;
  try {
    await ctx.pc.simulateContract({
      account: ctx.account,
      address: ctx.vault,
      abi: ABI,
      functionName: "executeSlice",
      args: [id],
      gas: GAS_LIMIT,
    });
    hash = await ctx.wc.writeContract({
      address: ctx.vault,
      abi: ABI,
      functionName: "executeSlice",
      args: [id],
      gas: GAS_LIMIT,
      chain: ctx.chain,
      account: ctx.account,
    });
  } catch (err) {
    const name = revertName(err);
    if (name && QUIET_REVERTS.has(name)) return;
    if (name) {
      log(`order ${id} executeSlice reverted with ${name}, not sent`);
      return;
    }
    throw err;
  }

  // Recorded before waiting, so a failed wait never leads to a second tx for this order.
  ctx.pending.set(id, { hash, amount, sentAt: Date.now() });
  log(`order ${id} sent executeSlice (${formatUnits(amount, 18)} MON) tx ${hash}`);

  try {
    const receipt = await ctx.pc.waitForTransactionReceipt({
      hash,
      timeout: RECEIPT_TIMEOUT_MS,
      pollingInterval: 500,
    });
    ctx.pending.delete(id);
    reportReceipt(ctx, id, hash, amount, receipt);
  } catch (err) {
    if (err instanceof WaitForTransactionReceiptTimeoutError) {
      log(`order ${id} tx ${hash} not mined yet, will check next poll`);
      return;
    }
    throw err;
  }
}

async function tick(ctx) {
  const latest = await ctx.pc.getBlock({ blockTag: "latest" });
  const now = latest.timestamp;

  for (const [id, { hash, amount, sentAt }] of [...ctx.pending]) {
    let receipt = null;
    try {
      receipt = await ctx.pc.getTransactionReceipt({ hash });
    } catch (err) {
      if (err.name !== "TransactionReceiptNotFoundError") throw err;
    }
    if (!receipt) {
      // A tx that never lands (dropped from the mempool) must not block the order forever.
      if (Date.now() - sentAt > PENDING_EXPIRY_MS) {
        ctx.pending.delete(id);
        log(`order ${id} tx ${hash} not mined after ${PENDING_EXPIRY_MS / 1000}s, will retry`);
      }
      continue;
    }
    ctx.pending.delete(id);
    reportReceipt(ctx, id, hash, amount, receipt);
  }

  const next = await ctx.pc.readContract({ address: ctx.vault, abi: ABI, functionName: "nextOrderId" });
  for (let id = 1n; id < next; id++) {
    if (ctx.inactive.has(id) || ctx.pending.has(id)) continue;

    const order = await ctx.pc.readContract({ address: ctx.vault, abi: ABI, functionName: "getOrder", args: [id] });
    if (!order.active || order.remaining === 0n) {
      ctx.inactive.add(id);
      continue;
    }
    if (order.nextExecAt > now) continue;

    await executeSlice(ctx, id, order, now);
  }
}

async function withRetry(label, fn, ctx) {
  let delay = ctx.pollMs;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof FatalError) throw err;
      log(`${label} failed: ${oneLine(err)}. Retrying in ${delay} ms`);
      await sleep(delay);
      delay = Math.min(delay * 2, MAX_BACKOFF_MS);
    }
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const rpcUrl = process.env.RPC_URL || "https://rpc.monad.xyz";
  const account = loadAccount();
  const vault = resolveVault();
  const pollMs = parsePollMs();
  const dryRun = process.env.DRY_RUN === "1";

  const chain = defineChain({
    id: 143,
    name: "Monad",
    nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
  });
  const transport = http(rpcUrl, { timeout: 20_000 });
  const pc = createPublicClient({ chain, transport });
  const wc = createWalletClient({ chain, transport, account });

  const ctx = {
    pc,
    wc,
    chain,
    account,
    vault,
    pollMs,
    dryRun,
    minSliceWei: 0n,
    inactive: new Set(),
    pending: new Map(),
  };

  await withRetry("startup", async () => {
    const chainId = await pc.getChainId();
    if (chainId !== 143) throw new FatalError(`RPC reports chain ${chainId}, expected 143`);
    const code = await pc.getCode({ address: vault });
    if (!code || code === "0x") throw new FatalError(`no contract code at EBB_VAULT ${vault} on this RPC`);
    ctx.minSliceWei = await pc.readContract({ address: vault, abi: ABI, functionName: "minSliceWei" });
    ctx.balance = await pc.getBalance({ address: account.address });
  }, ctx);

  log(`keeper ${account.address} balance ${formatUnits(ctx.balance, 18)} MON`);
  log(`chain 143 rpc ${new URL(rpcUrl).origin} vault ${vault} poll ${pollMs} ms${dryRun ? " DRY_RUN" : ""}`);

  for (;;) {
    try {
      await tick(ctx);
      await sleep(pollMs);
    } catch (err) {
      if (err instanceof FatalError) throw err;
      log(`poll failed: ${oneLine(err)}`);
      await sleep(Math.min(pollMs * 2, MAX_BACKOFF_MS));
    }
  }
}

process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));

main().catch((err) => {
  console.error(`keeper stopped: ${oneLine(err)}`);
  process.exit(1);
});
