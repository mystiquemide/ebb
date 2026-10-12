# Ebb: Tasks

Order is backend first, interface last. Each task ends with a verification step.

| # | Task | Depends on | Done when |
|---|---|---|---|
| 1 | Install Foundry, scaffold `contracts/` with forge-std | none | `forge build` passes |
| 2 | Kuru interface + mainnet-fork spike: one direct market sell of 200 MON from a test contract | 1 | Fork test confirms minAmountOut units, USDC credited to caller, fill-or-kill behaviour |
| 3 | `EbbVault`: create, executeSlice, cancel, withdrawProceeds, events | 2 | Compiles |
| 4 | Fork tests: full order lifecycle, floor skip, cancel mid-order, remainder merge, early-call revert, non-owner cancel revert, reentrancy | 3 | All tests pass on a Monad mainnet fork |
| 5 | Deploy script and mainnet deploy (after wallet top-up) | 4 | Contract address recorded, source verified if an explorer verifier is available |
| 6 | Keeper script (viem) | 5 | Executes a due slice on mainnet, tx hash logged |
| 7 | Web app scaffold: Vite, React, TS, viem, design tokens | 5 | Builds, connects wallet, reads Kuru best bid |
| 8 | New order screen with preview and impact estimate from getL2Book | 7 | Creates a real order on mainnet |
| 9 | Live order screen: progress, fills, averages, cancel, withdraw | 8 | Shows a real order filling live |
| 10 | History screen and landing page | 9 | Both render with real data |
| 11 | README, architecture diagram, contract addresses, demo tx links | 10 | Renders on GitHub |
| 12 | QA pass and second-opinion audit of the contract | 11 | No open critical or medium issues |

## Demo script (about 2 minutes)

1. Landing: the unlock stat and the problem in one line.
2. New order: 1,000 MON, 200 MON slices, 30-second interval, floor just under the bid. Preview shows what a single market sell would cost.
3. Create order, one wallet confirmation.
4. Live screen: slices fill one by one, each with a real transaction link. Average price holds near arrival price.
5. Show a skipped slice by raising the floor on a second small order, or explain the floor guarantee.
6. Cancel or let it finish, withdraw USDC.
7. Close: every Monad token with an unlock schedule needs this.

## Funding needed

About 1,030 MON in the deployer wallet for the 1,000 MON demo (10 MON reserve plus gas). Proceeds return as USDC.
