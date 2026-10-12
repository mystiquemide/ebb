import { useState, type FormEvent } from "react";
import { parseEventLogs } from "viem";
import { ebbVaultAbi } from "../abi/ebbVault";
import { TxLink } from "../components/ExplorerLink";
import { Field } from "../components/Field";
import { Notice } from "../components/Notice";
import { Skeleton } from "../components/Skeleton";
import { TideBar } from "../components/TideBar";
import { TxButton, type TxPhase } from "../components/TxButton";
import { METAMASK_URL, RABBY_URL, RESERVE_WEI, VAULT_ADDRESS, publicClient } from "../lib/chain";
import { estimateMarketSell, readMarket, type Market } from "../lib/book";
import { friendlyError } from "../lib/errors";
import { formatDuration, formatFixed, formatMon, formatPrice, formatUsdc, parseDecimal } from "../lib/format";
import { useLoader } from "../lib/hooks";
import { slicePlan, validateNewOrder } from "../lib/plan";
import { useWallet } from "../lib/wallet";

/** Plain decimal string with no thousands separators, so parseDecimal accepts it. */
function plain(wei: bigint, decimals: number, maxDp: number): string {
  const scale = 10n ** BigInt(decimals);
  const whole = wei / scale;
  const frac = (wei % scale).toString().padStart(decimals, "0").slice(0, maxDp).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

const SLICE_CHIPS = [
  { label: "200", value: "200" },
  { label: "500", value: "500" },
  { label: "1,000", value: "1000" },
];
const INTERVAL_CHIPS = [
  { label: "10s", value: "10" },
  { label: "30s", value: "30" },
  { label: "1m", value: "60" },
  { label: "5m", value: "300" },
];
const LIMIT_CHIPS = [1, 2, 5];
const DEFAULT_LIMIT_PCT = 5;

type FieldName = "amount" | "slice" | "interval" | "limit";

function fieldOf(problem: string): FieldName | null {
  if (/amount/i.test(problem)) return "amount";
  if (/slice/i.test(problem)) return "slice";
  if (/interval/i.test(problem)) return "interval";
  if (/limit/i.test(problem)) return "limit";
  return null;
}

export function NewOrder() {
  const w = useWallet();
  const market = useLoader<Market>(readMarket, [], { pollMs: 5_000 });
  const balance = useLoader(
    async () => (w.address ? publicClient.getBalance({ address: w.address }) : undefined),
    [w.address],
  );

  const [amountStr, setAmountStr] = useState("");
  const [sliceStr, setSliceStr] = useState("200");
  const [intervalStr, setIntervalStr] = useState("30");
  const [limitStr, setLimitStr] = useState("");
  const [limitTouched, setLimitTouched] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [phase, setPhase] = useState<TxPhase>("idle");
  const [hash, setHash] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const bidE18 = market.data?.bidE18;
  const limitFor = (pct: number) => (bidE18 === undefined ? "" : plain((bidE18 * BigInt(100 - pct)) / 100n, 18, 6));
  const defaultLimit = limitFor(DEFAULT_LIMIT_PCT);
  const limitShown = limitTouched ? limitStr : defaultLimit;

  const total = parseDecimal(amountStr, 18);
  const slice = parseDecimal(sliceStr, 18);
  const intervalValid = /^\d+$/.test(intervalStr.trim());
  const interval = intervalValid ? BigInt(intervalStr.trim()) : null;
  const limitParsed = parseDecimal(limitShown, 6);
  const limitE18 = limitParsed === null ? null : limitParsed * 10n ** 12n;
  const limitFormatOk = limitShown === "" || limitParsed !== null;

  const balanceWei = balance.data;
  const overBalance = total !== null && balanceWei !== undefined && total > balanceWei;
  const overReserve = total !== null && balanceWei !== undefined && !overBalance && total > balanceWei - RESERVE_WEI;

  const rawProblem = validateNewOrder({ total, slice, interval, limitE18 });
  const problem = !limitFormatOk ? "Use at most 6 decimal places for the limit price." : rawProblem;
  const problemField = problem ? fieldOf(problem) : null;
  const plan = !problem && total !== null && slice !== null ? slicePlan(total, slice) : null;

  const limitAboveBid = limitE18 !== null && bidE18 !== undefined && limitE18 > bidE18;
  const gapBps =
    limitE18 !== null && bidE18 !== undefined && bidE18 > 0n ? ((limitE18 - bidE18) * 10_000n) / bidE18 : null;
  const minUsdc = total !== null && limitE18 !== null ? (total * limitE18) / 10n ** 30n : null;
  const impact =
    total !== null && market.data && total > 0n ? estimateMarketSell(market.data.book, total) : null;

  const ready = w.hasWallet && !!w.address && w.onMonad;
  const busy = phase !== "idle";
  const insufficient = overBalance;
  const blocked = !!problem || insufficient;

  const showErr = (field: FieldName, value: string): string | null => {
    if (field === "amount" && insufficient && balanceWei !== undefined) {
      return `Your wallet holds ${formatMon(balanceWei)} MON. This amount is more than that.`;
    }
    if (problemField !== field) return null;
    if (!attempted && value.trim() === "") return null;
    return problem;
  };

  const onAction = async () => {
    if (!w.hasWallet || busy) return;
    setSubmitError(null);
    if (!ready) {
      setPhase("connecting");
      try {
        await w.ensureReady();
      } catch (err) {
        setSubmitError(friendlyError(err));
      } finally {
        setPhase("idle");
      }
      return;
    }
    setAttempted(true);
    if (blocked || total === null || slice === null || interval === null || limitE18 === null) return;

    let navigated = false;
    try {
      setPhase("connecting");
      const { wallet, address } = await w.ensureReady();
      setPhase("checking");
      const { request } = await publicClient.simulateContract({
        account: address,
        address: VAULT_ADDRESS,
        abi: ebbVaultAbi,
        functionName: "createOrder",
        args: [slice, interval, limitE18],
        value: total,
      });
      setPhase("confirm");
      const txHash = await wallet.writeContract(request);
      setHash(txHash);
      setPhase("mining");
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      if (receipt.status !== "success") throw new Error("The order transaction reverted on chain.");
      const created = parseEventLogs({ abi: ebbVaultAbi, eventName: "OrderCreated", logs: receipt.logs });
      if (created.length === 0) throw new Error("Order created, but the id was not found in the receipt.");
      navigated = true;
      window.location.hash = `#/order/${created[0].args.id.toString()}`;
    } catch (err) {
      setSubmitError(friendlyError(err));
    } finally {
      if (!navigated) {
        setPhase("idle");
        setHash(null);
      }
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void onAction();
  };

  const bidText = bidE18 !== undefined ? `${formatPrice(bidE18)} USDC` : undefined;
  const maxWei = balanceWei !== undefined && balanceWei > RESERVE_WEI ? balanceWei - RESERVE_WEI : 0n;
  const maxAligned = maxWei - (maxWei % 10n ** 8n);
  const sliceCount = plan?.count ?? 0;

  const buttonLabel = !w.hasWallet
    ? "Connect wallet"
    : !w.address
      ? "Connect wallet"
      : !w.onMonad
        ? "Switch to Monad"
        : "Create order";

  return (
    <section className="container page">
      <div className="page-head">
        <h1>New order</h1>
        <p>
          Ebb sells the amount below in slices on Kuru MON/USDC. Nothing is sent until you confirm in your wallet.
        </p>
      </div>

      <div className="new-layout">
        <form className="card form-card" onSubmit={onSubmit} noValidate aria-label="Order settings">
          <Field
            id="amount"
            label="Amount (MON)"
            hint={
              w.address && balanceWei !== undefined
                ? `Wallet balance ${formatMon(balanceWei)} MON. Max keeps about 10 MON in the wallet for gas.`
                : w.address
                  ? "Loading your balance."
                  : "Connect a wallet to see your balance."
            }
            error={showErr("amount", amountStr)}
            invalid={!!showErr("amount", amountStr)}
            control={null}
          >
            <input
              id="amount"
              className="mono"
              inputMode="decimal"
              placeholder="0"
              autoComplete="off"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              aria-invalid={!!showErr("amount", amountStr)}
              aria-describedby={showErr("amount", amountStr) ? "amount-error" : "amount-hint"}
            />
            <span className="field-suffix">MON</span>
            <button
              type="button"
              className="copy-btn"
              disabled={maxAligned <= 0n}
              onClick={() => setAmountStr(plain(maxAligned, 18, 10))}
              style={{ minHeight: 32 }}
            >
              Max
            </button>
          </Field>

          <Field
            id="slice"
            label="Slice size (MON)"
            hint="Minimum 200 MON, the Kuru minimum order size."
            error={showErr("slice", sliceStr)}
            invalid={!!showErr("slice", sliceStr)}
            control={
              <div className="chips" role="group" aria-label="Slice size presets">
                {SLICE_CHIPS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className="chip"
                    aria-pressed={sliceStr === c.value}
                    onClick={() => setSliceStr(c.value)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            }
          >
            <input
              id="slice"
              className="mono"
              inputMode="decimal"
              value={sliceStr}
              onChange={(e) => setSliceStr(e.target.value)}
              aria-invalid={!!showErr("slice", sliceStr)}
            />
            <span className="field-suffix">MON</span>
          </Field>

          <Field
            id="interval"
            label="Interval (seconds)"
            hint="Time between slices. Anyone can run a slice once it is due."
            error={showErr("interval", intervalStr)}
            invalid={!!showErr("interval", intervalStr)}
            control={
              <div className="chips" role="group" aria-label="Interval presets">
                {INTERVAL_CHIPS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className="chip"
                    aria-pressed={intervalStr === c.value}
                    onClick={() => setIntervalStr(c.value)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            }
          >
            <input
              id="interval"
              className="mono"
              inputMode="numeric"
              value={intervalStr}
              onChange={(e) => setIntervalStr(e.target.value)}
              aria-invalid={!!showErr("interval", intervalStr)}
            />
            <span className="field-suffix">s</span>
          </Field>

          <Field
            id="limit"
            label="Limit price (USDC per MON)"
            hint="Each slice fills at or above this price, or is skipped. Starts 5% below the current bid."
            error={showErr("limit", limitShown)}
            invalid={!!showErr("limit", limitShown)}
            control={
              <div className="chips" role="group" aria-label="Limit price presets, percent below the bid">
                {LIMIT_CHIPS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className="chip"
                    disabled={bidE18 === undefined}
                    aria-pressed={bidE18 !== undefined && limitShown === limitFor(pct)}
                    onClick={() => {
                      setLimitTouched(true);
                      setLimitStr(limitFor(pct));
                    }}
                  >
                    {`-${pct}%`}
                  </button>
                ))}
              </div>
            }
          >
            <input
              id="limit"
              className="mono"
              inputMode="decimal"
              placeholder={bidE18 === undefined ? "Loading bid" : ""}
              value={limitShown}
              onChange={(e) => {
                setLimitTouched(true);
                setLimitStr(e.target.value);
              }}
              aria-invalid={!!showErr("limit", limitShown)}
            />
            <span className="field-suffix">USDC</span>
          </Field>

          {overReserve && (
            <Notice tone="warning">
              Monad wallets keep about 10 MON. This amount leaves less than that in your wallet, so gas may fail.
            </Notice>
          )}
          {limitAboveBid && (
            <Notice tone="warning">
              The limit is above the current bid. Slices will be skipped until the bid reaches it. You can still create the
              order.
            </Notice>
          )}
          {!w.hasWallet && (
            <Notice tone="info">
              No wallet found. Install{" "}
              <a className="ext-link" href={METAMASK_URL} target="_blank" rel="noreferrer">
                MetaMask
              </a>{" "}
              or{" "}
              <a className="ext-link" href={RABBY_URL} target="_blank" rel="noreferrer">
                Rabby
              </a>
              , then come back. <span className="sr-only">(opens in a new tab)</span>
            </Notice>
          )}
          {w.hasWallet && w.address && !w.onMonad && (
            <Notice tone="warning">Your wallet is on another network. Switch to Monad to create the order.</Notice>
          )}
          {submitError && <Notice tone="error">{submitError}</Notice>}

          <div className="sticky-submit">
            <TxButton
              phase={phase}
              idleLabel={buttonLabel}
              type="submit"
              disabled={!w.hasWallet || (ready && blocked)}
              hash={hash}
            />
          </div>
        </form>

        <aside className="card preview-card" aria-label="Order preview">
          <h2 style={{ fontSize: 24 }}>Preview</h2>

          {plan ? (
            <TideBar
              mode="preview"
              planned={sliceCount}
              filled={0}
              sizes={Array.from({ length: sliceCount }, (_, i) => (i === sliceCount - 1 ? plan.last : slice ?? 0n))}
            />
          ) : (
            <p className="kv-note">Enter an amount and slice size to see the slice plan.</p>
          )}

          <dl className="kv">
            <div>
              <dt>Slices</dt>
              <dd>
                {plan
                  ? plan.count === 1
                    ? "1 slice"
                    : `${plan.count} slices${plan.last !== slice ? `, last ${formatMon(plan.last)} MON` : ""}`
                  : "-"}
              </dd>
            </div>
            <div>
              <dt>Time from first to last slice</dt>
              <dd>
                {plan && interval !== null
                  ? plan.count === 1
                    ? "Immediate"
                    : formatDuration(Number(interval) * (plan.count - 1))
                  : "-"}
              </dd>
            </div>
            <div>
              <dt>Current bid</dt>
              <dd>
                {bidText ?? (market.error && !market.data ? "Unavailable" : market.loading && !market.data ? <Skeleton width="90px" /> : "-")}
              </dd>
            </div>
            <div>
              <dt>Limit vs bid</dt>
              <dd className={limitAboveBid ? "is-warn" : undefined}>
                {gapBps === null
                  ? "-"
                  : gapBps === 0n
                    ? "At bid"
                    : `${formatFixed(gapBps < 0n ? -gapBps : gapBps, 2, 2, 2)}% ${gapBps < 0n ? "below" : "above"} bid`}
              </dd>
            </div>
            <div>
              <dt>Minimum USDC if every slice fills at limit</dt>
              <dd>{minUsdc !== null ? `${formatUsdc(minUsdc)} USDC` : "-"}</dd>
            </div>
            <div>
              <dt>Selling all at once now</dt>
              <dd>
                {!impact
                  ? "-"
                  : impact.avgE18 === null
                    ? "No visible bids"
                    : impact.complete
                      ? `${formatPrice(impact.avgE18)} USDC avg, ${impact.belowBidBps !== null ? formatFixed(BigInt(impact.belowBidBps), 2, 2, 2) : "-"}% below bid`
                      : `Visible bids cover ${formatFixed(impact.filledWei, 18, 0, 0)} MON only`}
              </dd>
            </div>
          </dl>

          {impact && market.data && (
            <p className="kv-note">
              Estimate from Kuru's visible bids at block {market.data.block.toString()}. A market sell can fill differently.
            </p>
          )}
          {market.error && (
            <Notice tone="error" onRetry={market.reload}>
              Market data unavailable. {market.error}
            </Notice>
          )}
          <p className="kv-note">
            Amount and slice size must be multiples of 0.0000000001 MON. A final remainder below 200 MON joins the last
            slice.
          </p>
          {hash && phase === "mining" && (
            <p className="kv-note">
              Pending: <TxLink hash={hash} />
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}
