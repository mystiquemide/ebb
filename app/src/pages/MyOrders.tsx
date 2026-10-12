import { useState, type FormEvent } from "react";
import { Badge, type BadgeTone } from "../components/Badge";
import { Button, ButtonLink } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { Field } from "../components/Field";
import { Notice } from "../components/Notice";
import { Skeleton } from "../components/Skeleton";
import { TideBar } from "../components/TideBar";
import { METAMASK_URL, RABBY_URL } from "../lib/chain";
import { formatMon, formatPrice } from "../lib/format";
import { useDocumentTitle, useLoader } from "../lib/hooks";
import { slicePlan } from "../lib/plan";
import { readOrder, readOrderIds, type OrderView } from "../lib/vault";
import { useWallet } from "../lib/wallet";
import { parseOrderId } from "./OrderPage";

interface Row {
  id: bigint;
  order: OrderView;
}

async function loadRows(owner: `0x${string}`): Promise<Row[]> {
  const ids = await readOrderIds(owner);
  const orders = await Promise.all(ids.map((id) => readOrder(id)));
  return ids
    .map((id, i) => ({ id, order: orders[i] }))
    .sort((a, b) => (a.id === b.id ? 0 : a.id > b.id ? -1 : 1));
}

function statusOf(o: OrderView): { label: "Active" | "Completed" | "Cancelled"; tone: BadgeTone } {
  if (o.active) return { label: "Active", tone: "active" };
  return o.sold === o.totalSize ? { label: "Completed", tone: "completed" } : { label: "Cancelled", tone: "cancelled" };
}

export function MyOrders() {
  useDocumentTitle("My orders · Ebb");
  const w = useWallet();
  const rows = useLoader<Row[] | undefined>(
    async () => (w.address ? loadRows(w.address) : undefined),
    [w.address],
  );
  const [lookup, setLookup] = useState("");
  const [attempted, setAttempted] = useState(false);

  const lookupId = parseOrderId(lookup.trim());
  const lookupError =
    attempted && lookupId === null ? "Enter a whole order number, such as 12." : null;

  const onLookup = (e: FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (lookupId === null) return;
    window.location.hash = `#/order/${lookupId.toString()}`;
  };

  return (
    <section className="container page">
      <div className="page-head">
        <h1>My orders</h1>
        <p>Orders created from your connected wallet. Anyone can open an order by its number.</p>
      </div>

      <form className="card" onSubmit={onLookup} noValidate aria-label="Look up an order">
        <div className="lookup">
          <Field
            id="lookup"
            label="Look up an order by number"
            hint="Works for any order on Ebb, not only yours."
            error={lookupError}
            invalid={!!lookupError}
          >
            <input
              id="lookup"
              className="mono"
              inputMode="numeric"
              placeholder="e.g. 12"
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
              aria-invalid={!!lookupError}
            />
          </Field>
          <Button type="submit" variant="tinted" size="lg" className="lookup-btn" style={{ alignSelf: "end" }}>
            Open order
          </Button>
        </div>
      </form>

      <div style={{ height: 40 }} />

      {!w.hasWallet && (
        <Notice tone="info">
          No wallet found. Install{" "}
          <a className="ext-link" href={METAMASK_URL} target="_blank" rel="noreferrer">
            MetaMask
          </a>{" "}
          or{" "}
          <a className="ext-link" href={RABBY_URL} target="_blank" rel="noreferrer">
            Rabby
          </a>{" "}
          to see the orders you created. <span className="sr-only">(opens in a new tab)</span>
        </Notice>
      )}

      {w.hasWallet && !w.address && (
        <div className="empty">
          <h3>Connect a wallet to see your orders.</h3>
          <p>Lookup above still works without one.</p>
          <Button variant="tide" size="md" loading={w.connecting} onClick={() => void w.connect()}>
            Connect wallet
          </Button>
        </div>
      )}

      {w.address && rows.error && !rows.data && (
        <Notice tone="error" onRetry={rows.reload}>
          Could not load your orders. {rows.error}
        </Notice>
      )}

      {w.address && !rows.data && !rows.error && (
        <ul className="order-rows" aria-busy="true" aria-label="Loading orders">
          {Array.from({ length: 3 }, (_, i) => (
            <li key={i} className="skeleton-row">
              <Skeleton width="40%" height="1.4em" />
              <Skeleton height="12px" />
              <Skeleton width="70%" />
            </li>
          ))}
        </ul>
      )}

      {w.address && rows.data && rows.data.length === 0 && (
        <EmptyState title="No orders yet.">
          <p>Create one and it appears here.</p>
          <ButtonLink href="#/new" variant="tide" size="md">
            New order
          </ButtonLink>
        </EmptyState>
      )}

      {w.address && rows.data && rows.data.length > 0 && (
        <>
          {rows.error && (
            <Notice tone="error" onRetry={rows.reload}>
              Last refresh failed. Showing the previous read. {rows.error}
            </Notice>
          )}
          <ul className="order-rows" aria-label="Your orders">
            {rows.data.map(({ id, order }) => {
              const st = statusOf(order);
              const count = order.sliceSize > 0n ? slicePlan(order.totalSize, order.sliceSize).count : 0;
              const avg = order.sold > 0n ? (order.received * 10n ** 30n) / order.sold : null;
              return (
                <li key={id.toString()} className="order-row">
                  <div className="order-row-top">
                    <span className="order-row-id">#{id.toString()}</span>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </div>
                  <TideBar mode="mini" planned={count} filled={Math.min(order.slicesDone, count)} />
                  <dl className="order-row-figures">
                    <div>
                      <dt>Sold</dt>
                      <dd>
                        {formatMon(order.sold)} of {formatMon(order.totalSize)} MON
                      </dd>
                    </div>
                    <div>
                      <dt>Average price</dt>
                      <dd>{avg !== null ? `${formatPrice(avg)} USDC` : "None yet"}</dd>
                    </div>
                  </dl>
                  <a className="order-row-link" href={`#/order/${id.toString()}`}>
                    View order #{id.toString()}
                  </a>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
