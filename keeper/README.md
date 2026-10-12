# Ebb keeper

Sends `executeSlice` for every EbbVault order whose next slice is due. Anyone can run it. If two keepers race for the same slice, the loser's call reverts and it moves on.

## Run

```bash
cd keeper
npm install
PRIVATE_KEY=0x... npm start
```

The keeper reads the vault address from `../contracts/deployments/monad.json` unless `EBB_VAULT` is set.

## Environment

| Variable | Default | Notes |
|---|---|---|
| `PRIVATE_KEY` | required | Pays gas for `executeSlice`. The key is never logged. |
| `RPC_URL` | `https://rpc.monad.xyz` | Must report chain id 143. |
| `EBB_VAULT` | from `monad.json` | EbbVault address. |
| `POLL_MS` | `2000` | Poll interval. After a failed poll the keeper waits twice the interval, capped at 30 s. |
| `DRY_RUN` | unset | Set to `1` to log due slices without sending anything. |

## Gas limit

Every `executeSlice` is sent with `gas: 1300000`. Monad charges the full gas limit, not gas used, so a tight limit matters. The vault needs about 1.096M gas left before its Kuru call, and it reverts with `InsufficientGas` below that. 1.3M clears the check with margin.

## Output

One line per slice:

```
order 1 FILLED  200 MON -> 5.311 USDC @ 0.026555 USDC/MON, 400 MON left, tx 0x...
order 1 SKIPPED 200 MON kept in order (reason 1, Kuru rejected the slice), tx 0x...
```

A line with `sent executeSlice` appears when the transaction is broadcast, before its receipt.

## Running against a local RPC

Outbound HTTPS in some sandboxes must go through a proxy that Node's `fetch` does not use. In that case, point `RPC_URL` at a relay that forwards to Monad:

```bash
RPC_URL=http://127.0.0.1:8547 PRIVATE_KEY=0x... npm start
```

For a local test without touching mainnet, fork Monad with a Hardhat node and point the keeper at it. Deploy with `npx hardhat run scripts/deploy.js --network localfork` and set `RPC_URL=http://127.0.0.1:8555` and `EBB_VAULT` to the address that deploy wrote to `deployments/localfork.json`.
