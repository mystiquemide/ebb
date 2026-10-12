import { TxLink } from "./ExplorerLink";

export type FillRow =
  | {
      kind: "filled";
      key: string;
      slice: number;
      block: string;
      mon: string;
      usdc: string;
      price: string;
      txHash: string;
    }
  | {
      kind: "skipped";
      key: string;
      block: string;
      txHash: string;
    };

/** Desktop table. Under 640px each row becomes a stacked block (see components.css). */
export function FillsTable({ rows }: { rows: FillRow[] }) {
  return (
    <div className="table-wrap">
      <table className="fills">
        <caption className="sr-only">Slices filled and skipped, in chain order</caption>
        <thead>
          <tr>
            <th scope="col">Slice</th>
            <th scope="col">Block</th>
            <th scope="col" className="num">MON</th>
            <th scope="col" className="num">USDC</th>
            <th scope="col" className="num">Price</th>
            <th scope="col">Tx</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) =>
            r.kind === "filled" ? (
              <tr key={r.key}>
                <td className="mono" data-label="Slice">{r.slice}</td>
                <td className="mono" data-label="Block">{r.block}</td>
                <td className="mono num" data-label="MON">{r.mon}</td>
                <td className="mono num" data-label="USDC">{r.usdc}</td>
                <td className="mono num" data-label="Price">{r.price}</td>
                <td data-label="Tx"><TxLink hash={r.txHash} /></td>
              </tr>
            ) : (
              <tr key={r.key} className="fills-skip">
                <td className="fills-full" data-label="Result" colSpan={1}>
                  <span className="skip-tag">Skipped, book below limit</span>
                </td>
                <td className="mono" data-label="Block">{r.block}</td>
                <td className="mono num" data-label="MON">-</td>
                <td className="mono num" data-label="USDC">-</td>
                <td className="mono num" data-label="Price">-</td>
                <td data-label="Tx"><TxLink hash={r.txHash} /></td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
