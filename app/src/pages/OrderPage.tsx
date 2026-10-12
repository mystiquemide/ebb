import { useEffect, useState } from "react";
import { ebbVaultAbi } from "../abi/ebbVault";
import { AddressLink, TxLink } from "../components/ExplorerLink";
import { ErrorLine, Spinner } from "../components/Feedback";
import { TideBar, type TideSkip } from "../components/TideBar";
import { EXECUTE_GAS, POLL_MS, VAULT_ADDRESS, publicClient } from "../lib/chain";
import { friendlyError } from "../lib/errors";
import { formatCountdown, formatDuration, formatInt, formatMon, formatPrice, formatUsdc } from "../lib/format";
import { useLoader } from "../lib/hooks";
import { slicePlan } from "../lib/plan";
import { ZERO_ADDRESS, readHead, readOrder, readOrderEvents, type OrderEvent, type OrderView, type ChainHead } from "../lib/vault";
import { useWallet } from "../lib/wallet";

interface Snapshot {
  order: OrderView | null;
  head: ChainHead | null;
  events: OrderEvent[];
  fetchedAt: number;
}

export function parseOrderId(text: string): bigint | null {
  if (!/^\d+$/.test(text)) return null;
  const id = BigInt(text);
  return id > 0n ? id : null;
}

async function loadSnapshot(id: bigint): Promise<Snapshot> {
  const order = await readOrder(id);
  if (order.owner === ZERO_ADDRESS) {
    return { order: null, head: null, events: [], fetchedAt: Date.now() };
  }
  const [head, events] = await Promise.all([readHead(), readOrderEvents(id)]);
  return { order, head, events, fetchedAt: Date.now() };
}

export function OrderPage({ idText }: { idText: string }) {
  const w = useWallet();
  const id = parseOrderId(idText);
  const snap = useLoader(
    async () => (id === null ? null : loadSnapshot(id)),
    [idText],
    { pollMs: POLL_MS, shouldPoll: (d) => d === undefined || (d !== null && d.order !== null && d.order.active) },
  );
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 1_000);
    return () => window.clearInterval(t);
  }, []);

  if (id === null) {
    return <NotFound text={idText} />;
  }
  const data = snap.data;
  if (!data && snap.error) {
    return (
      <section className="container page-order">
        <ErrorLine message={snap.error} onRetry={snap.reload} />
      </section>
    );
  }
  if (!data) {
    return (
      <section className="container page-order">
        <p className="muted">Loading order...</p>
      </section>
    );
  }
  if (!data.order || !data.head) {
    return <NotFound text={idText} />;
  }

  const order = data.order;
  const head = data.head;
  const now = head.timestamp + Math.floor((Date.now() - data.fetchedAt) / 1000);
  const isOwner = !!w.address && w.address.toLowerCase() === order.owner.toLowerCase();
  const status = order.active ? "Active" : order.sold === order.totalSize ? "Completed" : "Cancelled";

  const plan = order.sliceSize > 0n ? slicePlan(order.totalSize, order.sliceSize) : { count: 0, last: 0n };
  const sizes = Array.from({ length: plan.count }, (_, i) => (i === plan.count - 1 ? plan.last : order.sliceSize));

  const fills = data.events.filter((e): e is Extract<OrderEvent, { kind: "filled" }> => e.kind === "filled");
  const cancel = data.events.find((e): e is Extract<OrderEvent, { kind: "cancelled" }> => e.kind === "cancelled");
  const skips: TideSkip[] = [];
  const skipRows: Extract<OrderEvent, { kind: "skipped" }>[] = [];
  let filledSoFar = 0;
  for (const e of data.events) {
    if (e.kind === "filled") filledSoFar += 1;
    if (e.kind === "skipped") {
      skips.push({ notch: Math.min(filledSoFar, Math.max(plan.count - 1, 0)) });
      skipRows.push(e);
    }
  }

  const avgE18 = order.sold > 0n ? (order.received * 10n ** 30n) / order.sold : null;
  const pct = order.totalSize > 0n ? Number((order.sold * 10_000n) / order.totalSize) / 100 : 0;
  const secondsLeft = Number(order.nextExecAt) - now;
  const due = order.active && secondsLeft <= 0;

  const act = async (label: string, fn: (wallet: Awaited<ReturnType<typeof w.ensureReady>>["wallet"], account: `0x${string}`) => Promise<void>) => {
    setBusy(label);
    setActionError(null);
    try {
      const ready = await w.ensureReady();
      await fn(ready.wallet, ready.address);
      snap.reload();
    } catch (err) {
      setActionError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const execute = () =>
    act("Executing slice...", async (wallet, account) => {
      const { request } = await publicClient.simulateContract({
        account,
        address: VAULT_ADDRESS,
        abi: ebbVaultAbi,
        functionName: "executeSlice",
        args: [id],
        gas: EXECUTE_GAS,
      });
      const hash = await wallet.writeContract(request);
      await waitOk(hash);
    });

  const withdraw = () =>
    act("Withdrawing USDC...", async (wallet, account) => {
      const { request } = await publicClient.simulateContract({
        account,
        address: VAULT_ADDRESS,
        abi: ebbVaultAbi,
        functionName: "withdrawProceeds",
        args: [id],
      });
      await waitOk(await wallet.writeContract(request));
    });

  const cancelOrder = () => {
    if (!window.confirm("Cancel this order? Unsold MON and unwithdrawn USDC return to the owner wallet.")) return;
    void act("Cancelling...", async (wallet, account) => {
      const { request } = await publicClient.simulateContract({
        account,
        address: VAULT_ADDRESS,
        abi: ebbVaultAbi,
        functionName: "cancel",
        args: [id],
      });
      await waitOk(await wallet.writeContract(request));
    });
  };

  return (
    <section className="container page-order">
      <a href="#/orders" className="back-link small">My orders</a>
      <header className="order-head">
        <h1>Order #{id.toString()}</h1>
        <span className={`pill pill-${status.toLowerCase()}`}>{status}</span>
        <p className="small muted">
          Owner <AddressLink address={order.owner} />
        </p>
      </header>

      <div className="card">
        <div className="progress-head">
          <p className="big mono">
            {formatMon(order.sold)} of {formatMon(order.totalSize)} MON sold
          </p>
          <p className="mono muted">{pct.toFixed(1)}%</p>
        </div>
        <TideBar
          planned={plan.count}
          sizes={sizes}
          filled={Math.min(order.slicesDone, plan.count)}
          filledBlocks={fills.map((f) => f.blockNumber)}
          skips={skips}
        />
      </div>

      {status === "Completed" && (
        <p className="summary mono" role="status">
          {formatMon(order.sold)} MON sold, avg {avgE18 !== null ? formatPrice(avgE18) : "-"} USDC, {order.slicesDone}{" "}
          slices, 0 below limit
        </p>
      )}
      {status === "Cancelled" && (
        <p className="summary" role="status">
          Cancelled. {cancel ? `${formatMon(cancel.monReturned)} MON and ${formatUsdc(cancel.usdcReturned)} USDC returned to the owner.` : "Unsold MON returned to the owner."}
        </p>
      )}

      <div className="stats-grid">
        <Metric label="Average fill price" value={avgE18 !== null ? `${formatPrice(avgE18)} USDC` : "-"} />
        <Metric label="USDC received" value={`${formatUsdc(order.received)} USDC`} />
        <Metric label="Proceeds not withdrawn" value={`${formatUsdc(order.proceeds)} USDC`} />
        <Metric label="Slices filled" value={formatInt(order.slicesDone)} />
        <Metric label="Slices skipped" value={formatInt(order.slicesSkipped)} />
        <Metric
          label="Next slice"
          value={
            !order.active ? "-" : due ? "Due now" : formatCountdown(secondsLeft)
          }
        />
        <Metric label="Limit price" value={`${formatPrice(order.floorPrice)} USDC`} />
        <Metric label="Slice size" value={`${formatMon(order.sliceSize)} MON`} />
        <Metric label="Interval" value={formatDuration(Number(order.interval))} />
      </div>

      <div className="card">
        <h2>Actions</h2>
        {actionError && <ErrorLine message={actionError} />}
        <div className="actions">
          {order.active && (
            <button type="button" className="btn btn-primary" disabled={!due || busy !== null} onClick={execute}>
              {busy === "Executing slice..." && <Spinner />}
              {busy === "Executing slice..." ? "Executing slice..." : "Execute next slice"}
            </button>
          )}
          {isOwner && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={order.proceeds === 0n || busy !== null}
              onClick={withdraw}
            >
              {busy === "Withdrawing USDC..." && <Spinner />}
              {order.proceeds === 0n ? "No USDC to withdraw yet" : "Withdraw USDC"}
            </button>
          )}
          {isOwner && order.active && (
            <button type="button" className="btn btn-danger-outline" disabled={busy !== null} onClick={cancelOrder}>
              {busy === "Cancelling..." && <Spinner />}
              Cancel order
            </button>
          )}
        </div>
        <p className="small muted">
          {order.active && !due && `The next slice is due in ${formatCountdown(secondsLeft)}. Anyone can execute a due slice.`}
          {order.active && due && "The next slice is due. Anyone can execute it."}
          {!isOwner && order.active && "Only the owner wallet can withdraw or cancel."}
          {isOwner && order.proceeds === 0n && order.active && " Proceeds appear here after the first filled slice."}
        </p>
      </div>

      <div className="card">
        <h2>Fills</h2>
        {fills.length === 0 ? (
          <p className="muted small">No slices filled yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Block</th>
                  <th scope="col" className="num">MON</th>
                  <th scope="col" className="num">USDC</th>
                  <th scope="col" className="num">Price</th>
                  <th scope="col">Tx</th>
                </tr>
              </thead>
              <tbody>
                {fills.map((f, i) => (
                  <tr key={f.txHash + f.logIndex}>
                    <td className="mono">{i + 1}</td>
                    <td className="mono">{f.blockNumber.toString()}</td>
                    <td className="mono num">{formatMon(f.monSold)}</td>
                    <td className="mono num">{formatUsdc(f.usdcReceived)}</td>
                    <td className="mono num">{formatPrice(f.avgPriceE18)}</td>
                    <td><TxLink hash={f.txHash} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {skipRows.length > 0 && (
          <ul className="skip-list">
            {skipRows.map((s) => (
              <li key={s.txHash + s.logIndex} className="danger-text">
                <span className="skip-badge">skipped</span> book below limit, block <span className="mono">{s.blockNumber.toString()}</span>{" "}
                <TxLink hash={s.txHash} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

async function waitOk(hash: `0x${string}`): Promise<void> {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("The transaction reverted on chain.");
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span className="metric-label small muted">{label}</span>
      <span className="metric-value mono">{value}</span>
    </div>
  );
}

function NotFound({ text }: { text: string }) {
  return (
    <section className="container page-order">
      <h1>Order not found</h1>
      <p className="muted">No order with id {text} exists on this vault.</p>
      <a href="#/orders">My orders</a>
    </section>
  );
}
