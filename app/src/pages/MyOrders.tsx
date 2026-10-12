import { ErrorLine } from "../components/Feedback";
import { formatMon, formatPrice } from "../lib/format";
import { useLoader } from "../lib/hooks";
import { readOrder, readOrderIds, type OrderView } from "../lib/vault";
import { useWallet } from "../lib/wallet";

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

function statusOf(o: OrderView): "Active" | "Completed" | "Cancelled" {
  if (o.active) return "Active";
  return o.sold === o.totalSize ? "Completed" : "Cancelled";
}

export function MyOrders() {
  const w = useWallet();
  const rows = useLoader(
    async () => (w.address ? loadRows(w.address) : []),
    [w.address],
  );

  if (!w.hasWallet) {
    return (
      <section className="container page-list">
        <h1>My orders</h1>
        <p className="muted">No wallet found. Install an injected wallet such as MetaMask or Rabby.</p>
      </section>
    );
  }
  if (!w.address) {
    return (
      <section className="container page-list">
        <h1>My orders</h1>
        <p className="muted">Connect the wallet that created your orders.</p>
        <button type="button" className="btn btn-primary" onClick={() => void w.connect()} disabled={w.connecting}>
          {w.connecting ? "Connecting..." : "Connect wallet"}
        </button>
      </section>
    );
  }

  return (
    <section className="container page-list">
      <h1>My orders</h1>
      {rows.error && <ErrorLine message={rows.error} onRetry={rows.reload} />}
      {!rows.data && !rows.error && <p className="muted">Loading orders...</p>}
      {rows.data && rows.data.length === 0 && (
        <div className="card empty">
          <p>No orders yet.</p>
          <a href="#/new">Create an order</a>
        </div>
      )}
      {rows.data && rows.data.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th scope="col">Status</th>
                <th scope="col" className="num">Sold / total</th>
                <th scope="col" className="num">Avg price</th>
                <th scope="col"><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.data.map(({ id, order }) => {
                const avg = order.sold > 0n ? (order.received * 10n ** 30n) / order.sold : null;
                return (
                  <tr key={id.toString()}>
                    <td className="mono">#{id.toString()}</td>
                    <td>{statusOf(order)}</td>
                    <td className="mono num">
                      {formatMon(order.sold)} / {formatMon(order.totalSize)} MON
                    </td>
                    <td className="mono num">{avg !== null ? formatPrice(avg) : "-"}</td>
                    <td>
                      <a href={`#/order/${id.toString()}`}>View</a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
