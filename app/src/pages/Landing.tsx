import { ErrorLine } from "../components/Feedback";
import { formatPrice } from "../lib/format";
import { useLoader } from "../lib/hooks";
import { readBestBidAsk } from "../lib/vault";

export function Landing() {
  const bid = useLoader(readBestBidAsk, [], { pollMs: 10_000 });

  return (
    <>
      <section className="container hero">
        <h1>Sell size on Monad without moving the market.</h1>
        <p className="lede">
          Large orders leave the book slowly, one slice at a time, at or above a limit price you set.
        </p>
        <a className="btn btn-primary btn-large" href="#/new">
          Launch app
        </a>
      </section>

      <section className="container" aria-label="Key facts">
        <div className="stats">
          <div className="stat">
            <span className="stat-value mono">~16.6B MON</span>
            <span className="stat-label">
              begins unlocking in late November 2026.{" "}
              <a href="https://www.monad.xyz/announcements/mon-tokenomics-overview" target="_blank" rel="noreferrer">
                Source
              </a>
            </span>
          </div>
          <div className="stat">
            <span className="stat-value mono">200 MON</span>
            <span className="stat-label">minimum slice on Kuru</span>
          </div>
          <div className="stat">
            <span className="stat-value mono">
              {bid.data ? `${formatPrice(bid.data.bid)} USDC` : bid.loading ? "Loading..." : "Unavailable"}
            </span>
            <span className="stat-label">Kuru best bid, read from Monad</span>
            {bid.error && <ErrorLine message={bid.error} onRetry={bid.reload} />}
          </div>
        </div>
      </section>

      <section className="container section" aria-labelledby="how-title">
        <h2 id="how-title">How it works</h2>
        <ol className="steps">
          <li>
            <span className="step-num mono">1</span>
            <div>
              <h3>Set the rules</h3>
              <p>Choose the amount, the slice size, the interval and a limit price.</p>
            </div>
          </li>
          <li>
            <span className="step-num mono">2</span>
            <div>
              <h3>Ebb sells one slice per interval</h3>
              <p>Each slice is sold on Kuru. A slice that cannot fill at your limit price is skipped and retried on the next interval.</p>
            </div>
          </li>
          <li>
            <span className="step-num mono">3</span>
            <div>
              <h3>Cancel or withdraw any time</h3>
              <p>Unsold MON and USDC proceeds are yours to take back at any point.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="container section" aria-labelledby="guarantees-title">
        <h2 id="guarantees-title">Guarantees</h2>
        <ul className="guarantees">
          <li>Slices fill at or above your limit price, or not at all.</li>
          <li>You can cancel any time. Unsold MON and unwithdrawn USDC return to your wallet.</li>
          <li>No admin keys. The contract cannot be paused or upgraded.</li>
          <li>Anyone can trigger a due slice, so no single operator can stall an order.</li>
        </ul>
      </section>
    </>
  );
}
