import { useState, type FormEvent } from "react";
import { parseEventLogs } from "viem";
import { ebbVaultAbi } from "../abi/ebbVault";
import { ErrorLine, Spinner } from "../components/Feedback";
import { RESERVE_WEI, VAULT_ADDRESS, publicClient } from "../lib/chain";
import { friendlyError } from "../lib/errors";
import { formatDuration, formatFixed, formatMon, formatPrice, formatUsdc, parseDecimal } from "../lib/format";
import { useLoader } from "../lib/hooks";
import { slicePlan, validateNewOrder } from "../lib/plan";
import { readBestBidAsk } from "../lib/vault";
import { useWallet } from "../lib/wallet";

type Phase = "connecting" | "checking" | "confirm" | "mining" | null;

const PHASE_TEXT: Record<Exclude<Phase, null>, string> = {
  connecting: "Connecting wallet...",
  checking: "Checking the order...",
  confirm: "Confirm in your wallet...",
  mining: "Waiting for Monad confirmation...",
};

export function NewOrder() {
  const w = useWallet();
  const bid = useLoader(readBestBidAsk, [], { pollMs: 5_000 });
  const balance = useLoader(
    async () => (w.address ? publicClient.getBalance({ address: w.address }) : undefined),
    [w.address],
  );

  const [amountStr, setAmountStr] = useState("");
  const [sliceStr, setSliceStr] = useState("200");
  const [intervalStr, setIntervalStr] = useState("30");
  const [limitStr, setLimitStr] = useState("");
  const [limitTouched, setLimitTouched] = useState(false);
  const [phase, setPhase] = useState<Phase>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const bidE18 = bid.data?.bid;
  const defaultLimit = bidE18 !== undefined ? formatFixed((bidE18 * 95n) / 100n, 18, 6, 6) : "";
  const limitShown = limitTouched ? limitStr : defaultLimit;

  const total = parseDecimal(amountStr, 18);
  const slice = parseDecimal(sliceStr, 18);
  const intervalValid = /^\d+$/.test(intervalStr.trim());
  const interval = intervalValid ? BigInt(intervalStr.trim()) : null;
  const limitParsed = parseDecimal(limitShown, 6);
  const limitE18 = limitParsed === null ? null : limitParsed * 10n ** 12n;

  const problem = validateNewOrder({ total, slice, interval, limitE18 });
  const plan = !problem && total !== null && slice !== null ? slicePlan(total, slice) : null;
  const overReserve =
    total !== null && balance.data !== undefined && total > balance.data - RESERVE_WEI;
  const limitAboveBid = limitE18 !== null && bidE18 !== undefined && limitE18 > bidE18;
  const gapBps =
    limitE18 !== null && bidE18 !== undefined && bidE18 > 0n ? ((limitE18 - bidE18) * 10_000n) / bidE18 : null;
  const proceedsAtLimit = total !== null && limitE18 !== null ? (total * limitE18) / 10n ** 30n : null;
  const busy = phase !== null;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (problem || total === null || slice === null || interval === null || limitE18 === null) return;
    setSubmitError(null);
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
      const hash = await wallet.writeContract(request);
      setPhase("mining");
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The order transaction reverted on chain.");
      const created = parseEventLogs({ abi: ebbVaultAbi, eventName: "OrderCreated", logs: receipt.logs });
      if (created.length === 0) throw new Error("Order created, but the id was not found in the receipt.");
      window.location.hash = `#/order/${created[0].args.id.toString()}`;
    } catch (err) {
      setSubmitError(friendlyError(err));
    } finally {
      setPhase(null);
    }
  };

  const buttonLabel = !w.hasWallet ? "No wallet found" : phase ? PHASE_TEXT[phase] : "Create order";

  return (
    <section className="container page-new">
      <h1>New order</h1>
      <p className="lede small">Ebb sells the amount below in slices on Kuru MON/USDC.</p>

      <div className="new-layout">
        <form className="card form" onSubmit={onSubmit} noValidate>
          <div className="field">
            <label htmlFor="amount">Amount (MON)</label>
            <input
              id="amount"
              className="mono"
              inputMode="decimal"
              placeholder="0"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              aria-describedby="amount-hint"
            />
            <span id="amount-hint" className="hint small muted">
              {w.address && balance.data !== undefined
                ? `Wallet balance ${formatMon(balance.data)} MON.`
                : "Connect a wallet to see your balance."}
            </span>
            {overReserve && (
              <span className="warn small" role="alert">
                Monad wallets keep about 10 MON. This amount leaves less than that in your wallet.
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="slice">Slice size (MON)</label>
            <input
              id="slice"
              className="mono"
              inputMode="decimal"
              value={sliceStr}
              onChange={(e) => setSliceStr(e.target.value)}
              aria-describedby="slice-hint"
            />
            <span id="slice-hint" className="hint small muted">
              Minimum 200 MON, the Kuru minimum order size.
            </span>
          </div>

          <div className="field">
            <label htmlFor="interval">Interval (seconds)</label>
            <input
              id="interval"
              className="mono"
              inputMode="numeric"
              value={intervalStr}
              onChange={(e) => setIntervalStr(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="limit">Limit price (USDC per MON)</label>
            <input
              id="limit"
              className="mono"
              inputMode="decimal"
              value={limitShown}
              onChange={(e) => {
                setLimitTouched(true);
                setLimitStr(e.target.value);
              }}
              aria-describedby="limit-hint"
            />
            <span id="limit-hint" className="hint small muted">
              Each slice fills at or above this price, or is skipped. Defaults to 95% of the current bid.
            </span>
          </div>

          {problem && <p className="small muted" role="status">{problem}</p>}
          {submitError && <ErrorLine message={submitError} />}

          <button type="submit" className="btn btn-primary btn-large" disabled={busy || !!problem || !w.hasWallet}>
            {busy && <Spinner />}
            {buttonLabel}
          </button>
        </form>

        <aside className="card preview" aria-label="Order preview">
          <h2>Preview</h2>
          <dl className="kv">
            <dt>Slices</dt>
            <dd className="mono">
              {plan
                ? plan.count === 1
                  ? "1 slice"
                  : `${plan.count} slices${plan.last !== slice ? `, last ${formatMon(plan.last)} MON` : ""}`
                : "-"}
            </dd>
            <dt>Estimated duration</dt>
            <dd className="mono">
              {plan && interval !== null
                ? plan.count === 1
                  ? "Immediate"
                  : formatDuration(Number(interval) * (plan.count - 1))
                : "-"}
            </dd>
            <dt>Current bid</dt>
            <dd className="mono">{bidE18 !== undefined ? `${formatPrice(bidE18)} USDC` : bid.error ? "Unavailable" : "..."}</dd>
            <dt>Limit vs bid</dt>
            <dd className={`mono ${limitAboveBid ? "danger-text" : ""}`}>
              {gapBps === null
                ? "-"
                : gapBps === 0n
                  ? "At bid"
                  : `${formatFixed(abs(gapBps), 2, 2, 2)}% ${gapBps < 0n ? "below" : "above"} bid`}
            </dd>
            <dt>Minimum USDC if every slice fills at limit</dt>
            <dd className="mono">{proceedsAtLimit !== null ? `${formatUsdc(proceedsAtLimit)} USDC` : "-"}</dd>
          </dl>
          {limitAboveBid && (
            <p className="danger-text small" role="alert">
              The first slice will be skipped until the bid reaches your limit.
            </p>
          )}
          {bid.error && <ErrorLine message={bid.error} onRetry={bid.reload} />}
          <p className="small muted">
            Amount and slice size must be multiples of 0.0000000001 MON. A final remainder below 200 MON joins the
            last slice.
          </p>
        </aside>
      </div>
    </section>
  );
}

function abs(v: bigint): bigint {
  return v < 0n ? -v : v;
}
