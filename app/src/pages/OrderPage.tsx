import { useEffect, useState } from "react";
import type { Address, Hash, WalletClient } from "viem";
import { ebbVaultAbi } from "../abi/ebbVault";
import { AddressLink, CopyButton, TxLink } from "../components/ExplorerLink";
import { ButtonLink, Button } from "../components/Button";
import { Badge, type BadgeTone } from "../components/Badge";
import { Card } from "../components/Card";
import { Dialog } from "../components/Dialog";
import { FillsTable, type FillRow } from "../components/FillsTable";
import { LiveDot } from "../components/LiveDot";
import { Notice } from "../components/Notice";
import { Skeleton } from "../components/Skeleton";
import { Stat } from "../components/Stat";
import { TideBar } from "../components/TideBar";
import { ArrowLeftIcon } from "../components/Icons";
import { EXECUTE_GAS, POLL_MS, VAULT_ADDRESS, publicClient } from "../lib/chain";
import { friendlyError } from "../lib/errors";
import { formatCountdown, formatDuration, formatInt, formatMon, formatPrice, formatUsdc } from "../lib/format";
import { useDocumentTitle, useLoader } from "../lib/hooks";
import { slicePlan } from "../lib/plan";
import {
  ZERO_ADDRESS,
  readBestBidAsk,
  readHead,
  readOrder,
  readOrderEvents,
  type ChainHead,
  type CancelEvent,
  type CreatedEvent,
  type OrderEvent,
  type OrderView,
} from "../lib/vault";
import { useWallet } from "../lib/wallet";
import type { TxPhase } from "../components/TxButton";

interface Snapshot {
  order: OrderView | null;
  head: ChainHead | null;
  events: OrderEvent[];
  createdBlock: bigint | null;
  /** Kuru bid at the block the order was created. null when the RPC cannot serve that read. */
  arrivalE18: bigint | null;
  fetchedAt: number;
}

type TxKind = "execute" | "withdraw" | "cancel";

/** Arrival prices are fixed per order, so they are read once and kept. */
const arrivalCache = new Map<string, bigint | null>();

export function parseOrderId(text: string): bigint | null {
  if (!/^\d+$/.test(text)) return null;
  const id = BigInt(text);
  return id > 0n ? id : null;
}

async function loadSnapshot(id: bigint): Promise<Snapshot> {
  const order = await readOrder(id);
  if (order.owner === ZERO_ADDRESS) {
    return { order: null, head: null, events: [], createdBlock: null, arrivalE18: null, fetchedAt: Date.now() };
  }
  const [head, events] = await Promise.all([readHead(), readOrderEvents(id)]);
  const created = events.find((e): e is CreatedEvent => e.kind === "created") ?? null;
  const key = id.toString();
  let arrival = arrivalCache.get(key);
  if (arrival === undefined && created) {
    try {
      arrival = (await readBestBidAsk(created.blockNumber)).bid;
    } catch {
      arrival = null;
    }
    arrivalCache.set(key, arrival);
  }
  return {
    order,
    head,
    events,
    createdBlock: created?.blockNumber ?? null,
    arrivalE18: arrival ?? null,
    fetchedAt: Date.now(),
  };
}

function phaseLabel(phase: TxPhase, idle: string): string {
  switch (phase) {
    case "connecting":
      return "Connecting wallet...";
    case "checking":
      return "Checking...";
    case "confirm":
      return "Confirm in your wallet...";
    case "mining":
      return "Waiting for confirmation...";
    default:
      return idle;
  }
}

export function OrderPage({ idText }: { idText: string }) {
  const w = useWallet();
  const id = parseOrderId(idText);
  useDocumentTitle(id === null ? "Not found · Ebb" : `Order #${id.toString()} · Ebb`);

  const snap = useLoader(
    async () => (id === null ? null : loadSnapshot(id)),
    [idText],
    {
      pollMs: POLL_MS,
      shouldPoll: (d) => d === undefined || (d !== null && d.order !== null && d.order.active),
    },
  );
  const [, setTick] = useState(0);
  const [phase, setPhase] = useState<TxPhase>("idle");
  const [txKind, setTxKind] = useState<TxKind | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [done, setDone] = useState<{ text: string; hash: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 1_000);
    return () => window.clearInterval(t);
  }, []);

  if (id === null) return <OrderNotFound text={idText} />;

  const data = snap.data;
  if (!data && snap.error) {
    return (
      <section className="container page">
        <Notice tone="error" onRetry={snap.reload}>
          Could not load this order. {snap.error}
        </Notice>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="container page" aria-busy="true" aria-label="Loading order">
        <Skeleton width="180px" height="28px" />
        <div style={{ height: 24 }} />
        <Card variant="featured">
          <Skeleton width="60%" height="32px" />
          <div style={{ height: 20 }} />
          <Skeleton height="44px" />
        </Card>
        <div style={{ height: 16 }} />
        <div className="stat-grid">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i}>
              <Skeleton width="60%" />
              <div style={{ height: 10 }} />
              <Skeleton width="80%" height="1.4em" />
            </div>
          ))}
        </div>
      </section>
    );
  }
  if (!data.order || !data.head) return <OrderNotFound text={idText} />;

  const order = data.order;
  const head = data.head;
  const now = head.timestamp + Math.floor((Date.now() - data.fetchedAt) / 1000);
  const isOwner = !!w.address && w.address.toLowerCase() === order.owner.toLowerCase();
  const status: "Active" | "Completed" | "Cancelled" = order.active
    ? "Active"
    : order.sold === order.totalSize
      ? "Completed"
      : "Cancelled";
  const tone: BadgeTone = status === "Active" ? "active" : status === "Completed" ? "completed" : "cancelled";

  const plan = order.sliceSize > 0n ? slicePlan(order.totalSize, order.sliceSize) : { count: 0, last: 0n };
  const sizes = Array.from({ length: plan.count }, (_, i) => (i === plan.count - 1 ? plan.last : order.sliceSize));

  const cancel = data.events.find((e): e is CancelEvent => e.kind === "cancelled") ?? null;
  const skips: number[] = [];
  const rows: FillRow[] = [];
  let filledSoFar = 0;
  for (const e of data.events) {
    if (e.kind === "filled") {
      filledSoFar += 1;
      rows.push({
        kind: "filled",
        key: `${e.txHash}-${e.logIndex}`,
        slice: filledSoFar,
        block: e.blockNumber.toString(),
        mon: formatMon(e.monSold),
        usdc: formatUsdc(e.usdcReceived),
        price: formatPrice(e.avgPriceE18),
        txHash: e.txHash,
      });
    } else if (e.kind === "skipped") {
      skips.push(Math.min(filledSoFar, Math.max(plan.count - 1, 0)));
      rows.push({ kind: "skipped", key: `${e.txHash}-${e.logIndex}`, block: e.blockNumber.toString(), txHash: e.txHash });
    }
  }

  const avgE18 = order.sold > 0n ? (order.received * 10n ** 30n) / order.sold : null;
  const pct = order.totalSize > 0n ? (Number((order.sold * 10_000n) / order.totalSize) / 100).toFixed(1) : "0.0";
  const secondsLeft = Number(order.nextExecAt) - now;
  const due = order.active && secondsLeft <= 0;
  const busy = phase !== "idle";

  const send = async (kind: TxKind, submit: (wallet: WalletClient, account: Address) => Promise<Hash>, text: string) => {
    setTxError(null);
    setDone(null);
    setTxKind(kind);
    setPhase("connecting");
    try {
      const { wallet, address } = await w.ensureReady();
      setPhase("confirm");
      const hash = await submit(wallet, address);
      setTxHash(hash);
      setPhase("mining");
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The transaction reverted on chain.");
      setDone({ text, hash });
      snap.reload();
      return true;
    } catch (err) {
      setTxError(friendlyError(err));
      return false;
    } finally {
      setPhase("idle");
      setTxKind(null);
      setTxHash(null);
    }
  };

  const executeSlice = () =>
    send(
      "execute",
      async (wallet, account) => {
        const { request } = await publicClient.simulateContract({
          account,
          address: VAULT_ADDRESS,
          abi: ebbVaultAbi,
          functionName: "executeSlice",
          args: [id],
          gas: EXECUTE_GAS,
        });
        return wallet.writeContract(request);
      },
      "Transaction confirmed. The fills table shows the result of this slice.",
    );

  const withdraw = () => {
    const amount = order.proceeds;
    return send(
      "withdraw",
      async (wallet, account) => {
        const { request } = await publicClient.simulateContract({
          account,
          address: VAULT_ADDRESS,
          abi: ebbVaultAbi,
          functionName: "withdrawProceeds",
          args: [id],
        });
        return wallet.writeContract(request);
      },
      `Withdrew ${formatUsdc(amount)} USDC to your wallet.`,
    );
  };

  const cancelOrder = async () => {
    const ok = await send(
      "cancel",
      async (wallet, account) => {
        const { request } = await publicClient.simulateContract({
          account,
          address: VAULT_ADDRESS,
          abi: ebbVaultAbi,
          functionName: "cancel",
          args: [id],
        });
        return wallet.writeContract(request);
      },
      "Order cancelled. The MON and USDC are back in the owner wallet.",
    );
    if (ok) setConfirmOpen(false);
  };

  const showExecute = order.active && due;
  const showWithdraw = isOwner && order.proceeds > 0n;
  const showCancel = isOwner && order.active;
  const showOwnerNote = !isOwner && order.active;
  const showActions = showExecute || showWithdraw || showCancel || showOwnerNote || !!done || !!txError;

  let summary: string | null = null;
  if (status === "Completed") {
    summary = `Completed. ${formatMon(order.sold)} MON sold, average ${avgE18 !== null ? formatPrice(avgE18) : "-"} USDC, ${order.slicesDone} ${order.slicesDone === 1 ? "slice" : "slices"} filled, ${order.slicesSkipped} skipped.`;
  } else if (status === "Cancelled") {
    summary = cancel
      ? `Cancelled. ${formatMon(cancel.monReturned)} MON and ${formatUsdc(cancel.usdcReturned)} USDC returned to the owner.`
      : "Cancelled. Unsold MON returned to the owner.";
  }

  const created = data.createdBlock;

  return (
    <section className="container page">
      <a href="#/orders" className="back-link">
        <ArrowLeftIcon />
        My orders
      </a>

      <header className="order-head">
        <div className="order-head-row">
          <h1>Order #{id.toString()}</h1>
          <Badge tone={tone}>{status}</Badge>
        </div>
        <div className="order-head-meta">
          <span>
            Owner <AddressLink address={order.owner} /> <CopyButton value={order.owner} label="owner address" />
          </span>
          {created !== null && <span>Created at block {created.toString()}</span>}
        </div>
      </header>

      <Card variant="featured" className="tide-panel" data-tone="dark">
        <div className="row-split">
          <p className="big-figure">
            {formatMon(order.sold)} of {formatMon(order.totalSize)} MON sold
          </p>
          <p className="big-sub">{pct}%</p>
        </div>
        <TideBar
          mode="order"
          planned={plan.count}
          sizes={sizes}
          filled={Math.min(order.slicesDone, plan.count)}
          filledBlocks={data.events.filter((e) => e.kind === "filled").map((e) => e.blockNumber)}
          skips={skips}
        />
        <div className="tide-status">
          {status === "Active" && (
            <>
              <LiveDot label={`Live, every ${POLL_MS / 1000} s`} />
              <span>
                {due ? "Next slice is due now. Anyone can run it." : `Next slice in ${formatCountdown(secondsLeft)}.`}
              </span>
            </>
          )}
          {summary && <span role="status">{summary}</span>}
        </div>
      </Card>

      <div style={{ height: 16 }} />

      <div className="stat-grid">
        <Stat label="Average fill price" value={avgE18 !== null ? `${formatPrice(avgE18)} USDC` : "None yet"} />
        {data.arrivalE18 !== null && (
          <Stat
            label="Arrival price"
            value={`${formatPrice(data.arrivalE18)} USDC`}
            hint={created !== null ? `Kuru bid at block ${created.toString()}, when the order was created` : undefined}
          />
        )}
        <Stat label="USDC received" value={`${formatUsdc(order.received)} USDC`} />
        <Stat label="Proceeds not withdrawn" value={`${formatUsdc(order.proceeds)} USDC`} />
        <Stat label="Slices filled" value={formatInt(order.slicesDone)} />
        <Stat label="Slices skipped" value={formatInt(order.slicesSkipped)} hint={order.slicesSkipped > 0 ? "Book below limit when due" : undefined} />
        <Stat label="Limit price" value={`${formatPrice(order.floorPrice)} USDC`} hint="Each slice fills at or above this, or is skipped" />
        <Stat label="Slice size" value={`${formatMon(order.sliceSize)} MON`} />
        <Stat label="Interval" value={formatDuration(Number(order.interval))} />
      </div>

      {showActions && (
        <Card variant="bone" className="action-card" style={{ marginTop: 16 }}>
          <div className="stack">
            {done && <Notice tone="success">{done.text} <TxLink hash={done.hash} /></Notice>}
            {txError && <Notice tone="error">{txError}</Notice>}
            {busy && txHash && <p className="small muted">Pending: <TxLink hash={txHash} /></p>}
            {(showExecute || showWithdraw || showCancel) && (
              <div className="actions-row">
                {showExecute && (
                  <Button variant="tide" size="lg" loading={busy && txKind === "execute"} disabled={busy} onClick={() => void executeSlice()}>
                    {busy && txKind === "execute" ? phaseLabel(phase, "Execute next slice") : "Execute next slice"}
                  </Button>
                )}
                {showWithdraw && (
                  <Button variant="tinted" size="lg" loading={busy && txKind === "withdraw"} disabled={busy} onClick={() => void withdraw()}>
                    {busy && txKind === "withdraw" ? phaseLabel(phase, "Withdraw USDC") : `Withdraw ${formatUsdc(order.proceeds)} USDC`}
                  </Button>
                )}
                {showCancel && (
                  <Button variant="danger-tinted" size="lg" disabled={busy} onClick={() => setConfirmOpen(true)}>
                    Cancel order
                  </Button>
                )}
              </div>
            )}
            {showExecute && (
              <p className="small muted">A slice is due. Running it sells the next slice on Kuru, or skips it if the book is below your limit.</p>
            )}
            {showOwnerNote && <p className="small muted">Only the owner can withdraw or cancel.</p>}
          </div>
        </Card>
      )}

      <Card variant="bone" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 24 }}>Fills and skips</h2>
        {rows.length === 0 ? (
          <p className="small muted">No slices have run yet. The first slice runs once its interval passes.</p>
        ) : (
          <FillsTable rows={rows} />
        )}
      </Card>

      <Dialog
        open={confirmOpen}
        title={`Cancel order #${id.toString()}?`}
        onClose={() => setConfirmOpen(false)}
        dismissable={!busy}
      >
        <p>
          Cancelling stops this order for good. It returns <strong>{formatMon(order.remaining)} MON</strong> of unsold MON
          and <strong>{formatUsdc(order.proceeds)} USDC</strong> of proceeds you have not withdrawn to{" "}
          <span className="mono small">{order.owner.slice(0, 6)}...{order.owner.slice(-4)}</span>.
        </p>
        {txError && <Notice tone="error">{txError}</Notice>}
        <div className="dialog-actions">
          <Button variant="tinted" disabled={busy} onClick={() => setConfirmOpen(false)}>
            Keep order
          </Button>
          <Button variant="danger-tinted" loading={busy} onClick={() => void cancelOrder()}>
            {busy ? phaseLabel(phase, "Cancel order") : "Cancel order"}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}

function OrderNotFound({ text }: { text: string }) {
  return (
    <section className="container page not-found">
      <h1>No order #{text} on Ebb</h1>
      <p>Check the number. You can find orders you created under My orders.</p>
      <div className="actions-row">
        <ButtonLink href="#/orders" variant="tinted" size="lg">
          My orders
        </ButtonLink>
      </div>
    </section>
  );
}
