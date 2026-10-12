# Ebb: Architecture

## Overview

```
 Seller wallet ──createOrder{value: MON}──▶ EbbVault (Monad mainnet)
                                             │
 Keeper (or anyone) ──executeSlice(id)──────▶│──placeAndExecuteMarketSell{value}──▶ Kuru MON/USDC orderbook
                                             │◀──────────── USDC proceeds ────────────┘
 Seller wallet ◀──cancel / withdraw──────────┘

 Web app (React + viem) ──reads──▶ EbbVault state + events, Kuru bestBidAsk + getL2Book
```

Three parts:

1. `EbbVault` contract: holds every order, enforces the rules, trades on Kuru.
2. Keeper: a small Node process that finds due orders and calls `executeSlice`. Anyone can run it.
3. Web app: create orders, watch execution, see history. Reads chain state directly, no backend database.

## Contract: EbbVault

Solidity 0.8.x, Foundry. One immutable Kuru market per deployment (MON/USDC). No owner, no admin, no upgradeability.

### Storage

```solidity
struct Order {
    address owner;
    uint128 totalSize;      // MON wei deposited
    uint128 remaining;      // MON wei not yet sold
    uint128 sliceSize;      // MON wei per slice
    uint128 floorPrice;     // USDC per MON, 1e18-scaled (same scale as Kuru bestBidAsk)
    uint128 proceeds;       // USDC (6 decimals) received and not yet withdrawn
    uint128 sold;           // MON wei sold, for average price
    uint128 received;       // USDC received in total, for average price
    uint64  interval;       // seconds between slices
    uint64  nextExecAt;     // unix seconds
    uint32  slicesDone;
    uint32  slicesSkipped;
    bool    active;
}
mapping(uint256 => Order) public orders;
uint256 public nextOrderId;
```

### Functions

| Function | Who | Behaviour |
|---|---|---|
| `createOrder(sliceSize, interval, floorPrice) payable` | anyone | `msg.value` is the total. Requires sliceSize ≥ Kuru minSize, sliceSize and total aligned to Kuru size precision, total ≥ sliceSize, interval > 0, floor > 0. First slice is due immediately. Emits `OrderCreated`. |
| `executeSlice(id)` | anyone | Requires active and `block.timestamp ≥ nextExecAt`. Slice amount is `min(sliceSize, remaining)`, and if what would remain is below minSize the slice takes all of it. Computes `minOut = amount × floor`, converted to USDC units. Calls Kuru `placeAndExecuteMarketSell{value: amount}(size, minOut, false, true)` inside try/catch. Success: updates remaining, sold, received, proceeds, emits `SliceFilled`. Revert (book below floor or too thin for fill-or-kill): emits `SliceSkipped`, MON stays in the order. Either way sets `nextExecAt = now + interval`. Order closes when remaining is 0. |
| `cancel(id)` | owner | Marks inactive, returns remaining MON and all proceeds. Emits `OrderCancelled`. |
| `withdrawProceeds(id)` | owner | Sends accrued USDC at any time. |
| `getOrder(id)` view | anyone | Full struct for the app. |

### Events

```
OrderCreated(id, owner, total, sliceSize, interval, floorPrice)
SliceFilled(id, monSold, usdcReceived, avgPriceE18, remaining)
SliceSkipped(id, reasonCode)
OrderCancelled(id, monReturned, usdcReturned)
ProceedsWithdrawn(id, usdc)
```

### Safety

- Reentrancy guard on every state-changing function; state written before external calls.
- Received USDC measured as the vault's balance delta around the Kuru call, never trusted from return values alone.
- Fill-or-kill on each slice: a slice fills completely at or above the floor, or not at all.
- No admin keys, no pause, no upgrade path. Funds only move to the order owner or to Kuru.
- Native MON refunds use `call` with checked return.

### Open items to verify on a mainnet fork before deploying

1. Unit of Kuru `minAmountOut` for market sells (expected: quote token units, USDC 6 decimals).
2. Whether Kuru credits USDC directly to `msg.sender` when `isMargin = false`.
3. Behaviour of fill-or-kill when the book cannot fill the whole slice.
4. Whether contract-held MON is affected by Monad's reserve balance rule (expected: no, the rule targets EOA senders).

## Keeper

Node 22 script, viem.

- Every 2 seconds: read active orders (from `OrderCreated` logs plus `getOrder`), find those with `nextExecAt ≤ now`, send `executeSlice`.
- Uses the deployer key from env. Logs each transaction hash.
- Stateless and restart-safe. A second keeper racing it just loses the race; the contract rejects early calls.

## Web app

Vite + React + TypeScript + viem, injected wallet (MetaMask or Rabby on Monad mainnet). Deployed as a static site.

Screens:

1. Landing: headline, unlock stat, how it works, launch button.
2. New order: amount, slice size, interval, floor. Live preview: number of slices, duration, current bid, estimated impact of a single market sell (walked from `getL2Book`).
3. Live order: progress, fills table (block, MON, USDC, price, tx link), average price vs arrival price, impact avoided, cancel button.
4. History: orders by connected wallet.

Data sources: `EbbVault` events and `getOrder`, Kuru `bestBidAsk` and `getL2Book`. No server.

## Impact-avoided estimate

At order creation, the app walks Kuru's bids from `getL2Book` to price a single market sell of the full order. During execution it compares that to the actual average fill. Shown as an estimate, labelled as such.

## Config

| Name | Value |
|---|---|
| Chain | Monad mainnet, id 143 |
| RPC | https://rpc.monad.xyz |
| Kuru MON/USDC | 0x065C9d28E428A0db40191a54d33d5b7c71a9C394 |
| USDC | 0x754704Bc059F8C67012fEd69BC8A327a5aafb603 |
| minSize | 200 MON |
| sizePrecision | 1e10 (1 size unit = 1e8 wei) |

## Decisions

| Decision | Why |
|---|---|
| One shared vault, not a contract per order | One deployment, simpler indexing, cheaper |
| Permissionless trigger | No single operator can stall an order |
| Skip on floor breach instead of retrying in the same block | Predictable schedule, no gas burn on a falling book |
| Fill-or-kill slices | Keeps accounting exact and the floor guarantee simple |
| No backend database | Every number on screen comes from the chain |
