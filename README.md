# ebb

Sell size on Monad without moving the market.

Ebb sells a large MON position in slices, one per interval, straight into Kuru's onchain order book. Each slice fills at or above the seller's limit price or not at all. The seller can stop at any time.

Contract: [`0xBa6A4b8dc5e1Fd9051B18651291fC9D91bE4a0ba`](https://monadvision.com/address/0xBa6A4b8dc5e1Fd9051B18651291fC9D91bE4a0ba) on Monad mainnet · Built for Monad Metropolis, Track 01

## The problem

MON's first unlock cliff lands in late November 2026. Team tokens begin releasing at the one-year mark, and investor and Category Labs treasury tokens unlock 1/48 per month after a one-year cliff ([MON tokenomics](https://www.monad.xyz/announcements/mon-tokenomics-overview)). Every token launched on Monad has its own vesting schedule.

Anyone who needs to sell size into Kuru's MON/USDC book has two options today: one market order that walks the book and moves the price for every holder, or manual chunks over hours. OTC desks cover MON itself, but not most Monad-native tokens.

## How it works

```
seller ── createOrder{value: MON} ──▶ EbbVault ── placeAndExecuteMarketSell ──▶ Kuru MON/USDC
                                         ▲                                          │
keeper or anyone ── executeSlice(id) ────┘◀────────────── USDC ────────────────────┘
seller ◀── cancel / withdrawProceeds ── EbbVault
```

- The seller deposits MON and sets slice size, interval and limit price in one transaction.
- When a slice is due, anyone can call `executeSlice`. A keeper does it automatically.
- Each slice is a Kuru fill-or-kill market sell with `minAmountOut` set from the limit price.
- If the book is below the limit, Kuru rejects the slice, the MON stays in the order and the schedule moves on.
- The seller can withdraw USDC at any point and cancel to get back everything unsold.

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Guarantees and limits

- A slice fills at or above the limit price or does not fill. Enforced by Kuru's `minAmountOut` and checked again against the vault's USDC balance change.
- No owner, no admin, no pause, no upgrade path. Funds move only to the order owner or into Kuru.
- Anyone can trigger a due slice, so an order never depends on one operator.
- A caller cannot force skips by starving the Kuru call of gas: the vault forwards a fixed gas budget and rejects calls that cannot fund it.
- The limit price is the only price protection. Between the bid and the limit, a slice can fill anywhere.
- MON/USDC only. Minimum slice is 200 MON, Kuru's minimum order size.
- Monad charges the full gas limit, so each slice reserves 1.3M gas.
- Not audited.

## Live proof

Mainnet deployment: [deploy tx](https://monadvision.com/tx/0xa1f57e36f2569651cccd7a86655003660bfea4837f4e3ead2230b69b64127fb3), block 112,698,949.

Executed orders will be listed here with every slice linked.

## Tests

14 tests run against a fork of Monad mainnet, trading against Kuru's real order book.

- sells 200 MON from a contract and credits USDC to the caller
- minAmountOut is in USDC 6-decimal units
- fill-or-kill reverts when the book cannot fill the whole size
- creates an order, stores its fields and emits OrderCreated
- fills 200 MON slices, enforces the interval and runs the order to completion
- skips slices when the book is below the limit and keeps MON in the order
- lets the owner cancel mid-order and returns remaining MON and USDC proceeds
- lets the owner withdraw USDC proceeds mid-order and rejects a second empty withdrawal
- merges a sub-minimum tail into the last slice (500 MON in 200 + 300)
- rejects invalid order parameters
- rejects a gas-starved executeSlice instead of skipping the slice
- rejects MON sent directly to the vault
- lets any account execute a due slice
- does not let a malicious owner re-enter cancel or withdraw

## Run it

Contracts (Hardhat, forks Monad mainnet):

```bash
cd contracts
npm ci
npx hardhat test
```

If your network requires an HTTP proxy, start the bundled relay and point the fork at it:

```bash
npm run relay &
FORK_RPC_URL=http://127.0.0.1:8547 npx hardhat test
```

Keeper:

```bash
cd keeper
npm ci
PRIVATE_KEY=0x... npm start
```

See [keeper/README.md](keeper/README.md) for options.

## Repository

```
contracts/   EbbVault, Kuru interface, fork tests, deploy script
keeper/      executes due slices
app/         web app
docs/        PRD, architecture, design
```

## License

MIT
