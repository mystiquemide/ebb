# Ebb: Product Requirements

## One line

Sell or buy size on Monad without moving the market. Ebb splits a large order into slices and executes one slice per interval on Kuru's onchain order book, with a limit price the seller controls.

## Problem

Large token holders on Monad have two bad choices when they need to exit or rebalance:

1. Market-sell everything at once and eat the slippage on a thin book. Kuru's MON/USDC book trades roughly $28M a day, so a single large order walks the book and hurts every other holder too.
2. Slice the order by hand over hours or days, which is tedious, error-prone and impossible to do overnight.

The pressure is about to rise. Monad's first unlock cliff lands around 24 November 2026: about 10.7B team tokens, plus about 4.9B investor and about 1B Category Labs tokens (12/48 of their allocations), roughly 16.6B MON, followed by monthly unlocks until late 2029. Every Monad-native token with a vesting schedule will face the same problem.

Off-chain options exist for MON itself (OTC desks, CEX algos). Tokens that only trade on Monad have no such option.

## Users

| User | Need |
|---|---|
| Monad-native token teams and investors with unlocks | Exit gradually without crashing their own token |
| DAO and project treasuries | Rebalance in public, on a schedule the community can verify |
| Funds holding long-tail Monad tokens | Execute size where OTC desks won't quote |
| Large MON holders who prefer self-custody over OTC | A transparent alternative to a desk |

## Product (hackathon scope)

A seller deposits tokens into an Ebb order, sets the rules, and the order executes itself slice by slice on Kuru.

Order parameters:

- Market (MON/USDC at launch)
- Total size
- Slice size (Kuru minimum is 200 MON per order on MON/USDC)
- Interval between slices (in seconds)
- Limit price: a slice that would fill below this price is skipped, not forced
- Cancel at any time and withdraw what has not been sold

Each slice is a Kuru market sell with a minimum-out derived from the limit price, so a slice can never fill below the limit.

## User stories

1. As a seller, I create an order with total, slice size, interval and limit price, and fund it in one transaction.
2. As a seller, I watch fills land slice by slice with block numbers, prices and transaction links.
3. As a seller, I see my average fill price next to the price at the start and an estimate of what a single market sell would have cost me.
4. As a seller, I cancel at any time and get back unsold tokens and all proceeds.
5. As anyone, I can trigger the next due slice. Execution does not depend on one operator staying online.
6. As a viewer, I can see any order's full history onchain.

## Backlog (RICE, highest first)

| # | Item | Reach | Impact | Confidence | Effort | Score | In hackathon |
|---|---|---|---|---|---|---|---|
| 1 | Order vault contract: create, execute slice, cancel, withdraw | 10 | 3 | 0.9 | 2 | 13.5 | Yes |
| 2 | Limit price enforced as Kuru minAmountOut | 10 | 3 | 0.9 | 0.5 | 54 | Yes |
| 3 | Permissionless slice trigger plus keeper script | 8 | 2 | 0.9 | 1 | 14.4 | Yes |
| 4 | Live execution screen with fills and average price | 10 | 2 | 0.8 | 1.5 | 10.7 | Yes |
| 5 | Impact-avoided estimate from the live book | 8 | 2 | 0.7 | 1 | 11.2 | Yes |
| 6 | Create-order screen with preview | 10 | 1 | 0.9 | 1 | 9 | Yes |
| 7 | Single landing page | 10 | 1 | 0.9 | 0.5 | 18 | Yes |
| 8 | Buy-side orders (spend USDC to accumulate) | 6 | 2 | 0.7 | 1 | 8.4 | No |
| 9 | Participation cap (max % of recent volume per slice) | 6 | 2 | 0.5 | 2 | 3 | No |
| 10 | Multiple markets and ERC20 base tokens | 6 | 2 | 0.6 | 1.5 | 4.8 | No |
| 11 | Keeper reward for third-party triggers | 5 | 1 | 0.6 | 1 | 3 | No |

## KPIs

Hackathon:
- At least one complete order executed live on Monad mainnet, every slice linked to a real transaction
- Zero slices filled below the limit
- Cancel returns 100% of unsold tokens and proceeds

Post-hackathon:
- Volume executed through Ebb per month
- Number of distinct tokens and sellers
- Average execution price versus arrival price, compared with a single market order

## Out of scope for the hackathon

- Buy-side orders, participation caps, multi-market routing
- ERC20 base tokens (MON/USDC only, where MON is native)
- Keeper incentives and fee collection
- AMM routing through KuruFlow
- Audited production deployment for third-party funds

## Constraints and known facts

- Kuru MON/USDC market: `0x065C9d28E428A0db40191a54d33d5b7c71a9C394`, base is native MON, quote is USDC (6 decimals)
- Market params read live: sizePrecision 1e10, pricePrecision 1e8, minSize 200 MON, taker and maker fee 0 bps
- Sell call: `placeAndExecuteMarketSell(uint96 size, uint256 minAmountOut, bool isMargin, bool isFillOrKill)`, native MON sent as `msg.value`
- Monad reserve balance: an EOA below 10 MON can pay gas but not send value, so the demo wallet needs more than 10 MON plus the order size
- Demo order: 1,000 MON in five 200-MON slices, about $26 at current prices. Proceeds return as USDC, so the cost is spread and gas, not the principal

## Risks

| Risk | Mitigation |
|---|---|
| Contract holds user funds | Minimal surface: owner-only cancel and withdraw, no admin keys, no upgradeability, Foundry tests on a mainnet fork before any live deploy |
| Slice fails on thin book | minAmountOut from the limit price makes the slice revert or skip instead of filling badly |
| Keeper goes offline | Anyone can trigger a due slice |
| Big MON holders prefer OTC | Pitch MON as the proof case, Monad-native tokens as the market |
