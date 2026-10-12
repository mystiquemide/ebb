import { ButtonLink } from "../components/Button";
import { FaqItem } from "../components/Accordion";
import { Reveal } from "../components/Reveal";
import { CheckIcon } from "../components/Icons";
import {
  GITHUB_URL,
  KURU_BOOK,
  KURU_SITE_URL,
  TOKENOMICS_URL,
  VAULT_ADDRESS,
  addressUrl,
} from "../lib/chain";
import { useDocumentTitle } from "../lib/hooks";

const FAQ: Array<{ q: string; a: string }> = [
  {
    q: "What happens if the book is below my limit?",
    a: "The slice is skipped. The MON stays in the order, the schedule moves to the next interval, and the skip appears in the fills table with its transaction.",
  },
  {
    q: "Can Ebb take my funds?",
    a: "No. The contract has no owner or admin role, no pause and no upgrade path. MON moves only into Kuru for a sell, and USDC moves only to the order owner.",
  },
  {
    q: "Who triggers the slices?",
    a: "Anyone. A keeper runs due slices automatically, and you can run a due slice yourself from the order page.",
  },
  {
    q: "Why is the minimum slice 200 MON?",
    a: "200 MON is Kuru's minimum order size, and the contract rejects smaller slices. A final remainder below 200 MON joins the last slice.",
  },
  {
    q: "What if the keeper stops?",
    a: "Nothing stops. Any wallet can run a due slice from the order page. The MON stays in the order until it sells or you cancel.",
  },
  {
    q: "Can I change an order?",
    a: "No. The contract has no edit function. Cancel the order to get back unsold MON and unwithdrawn USDC, then create a new one.",
  },
  {
    q: "Which markets are supported?",
    a: "MON/USDC on Kuru only.",
  },
  {
    q: "Is it audited?",
    a: "No. Ebb has not been audited. The repository includes 14 fork tests against Kuru's live book. Read the contract before you send MON.",
  },
];

const ENFORCES = [
  "A fill must meet the limit. Kuru's minAmountOut is set from your limit price, and the vault checks the USDC it received.",
  "No owner, admin, pause or upgrade. Funds move only to the order owner or into Kuru.",
  "Anyone can trigger a due slice, so an order never depends on one operator.",
  "Gas cannot be used to force skips. The vault forwards a fixed gas budget and rejects calls that cannot fund it.",
];

const LIMITS = [
  "The limit price is the only price protection. Between the bid and your limit, a slice can fill anywhere.",
  "MON/USDC on Kuru only. The minimum slice is 200 MON, Kuru's minimum order size.",
  "Each slice reserves 1.3M gas, and Monad charges the full gas limit. Every executed slice costs gas, skipped ones included.",
  "You cannot edit an order. Cancel it and create a new one.",
  "Not audited.",
];

export function HowItWorks() {
  useDocumentTitle("How it works · Ebb");
  return (
    <>
      <section className="band band-hero" aria-labelledby="how-hero-title">
        <div className="container how-hero">
          <Reveal>
            <h1 id="how-hero-title">How Ebb sells</h1>
          </Reveal>
          <Reveal index={1}>
            <p>
              Ebb sends one slice per interval into Kuru's MON/USDC book. Each slice is a market sell with a minimum price, your
              limit price. This page covers the mechanics, the guarantees and the limits.
            </p>
          </Reveal>
          <Reveal index={2}>
            <div className="hero-actions" style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 32 }}>
              <ButtonLink href="#/new" variant="tide" size="lg">
                Start an order
              </ButtonLink>
              <ButtonLink href={addressUrl(VAULT_ADDRESS)} target="_blank" rel="noreferrer" variant="tinted" size="lg">
                View the contract
              </ButtonLink>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Mechanism diagram, dark */}
      <section className="band band-dark" data-tone="dark" aria-labelledby="diagram-title">
        <div className="container">
          <Reveal>
            <h2 id="diagram-title" className="headline-dark" style={{ fontSize: "clamp(32px, 3.6vw, 44px)" }}>
              Who does what
            </h2>
          </Reveal>
          <div className="how-diagram" role="img" aria-label="Seller creates an order with MON. EbbVault sells one slice per interval on Kuru. A keeper or anyone calls executeSlice when a slice is due. USDC returns to the vault and the seller withdraws it.">
            <Reveal className="how-node how-node-seller" index={0}>
              <span className="step-num">Seller</span>
              <h3>Your wallet</h3>
              <p>Deposits MON once, sets the rules, withdraws USDC, and cancels when you want.</p>
            </Reveal>
            <div className="how-edge how-edge-1" aria-hidden="true">
              <span>createOrder, MON attached</span>
              <span className="how-edge-line" />
            </div>
            <Reveal className="how-node how-node-core" index={1}>
              <span className="step-num">Contract</span>
              <h3>EbbVault</h3>
              <p>Holds the MON. Sells one slice per interval. No admin keys and no upgrade path.</p>
            </Reveal>
            <div className="how-edge how-edge-2" aria-hidden="true">
              <span>market sell, fill or kill</span>
              <span className="how-edge-line" />
            </div>
            <Reveal className="how-node how-node-kuru" index={2}>
              <span className="step-num">Market</span>
              <h3>Kuru MON/USDC</h3>
              <p>Onchain order book. Each slice fills at or above the minimum USDC, or the slice is skipped.</p>
            </Reveal>
            <div className="how-edge how-edge-3" aria-hidden="true">
              <span>executeSlice(id) when due</span>
              <span className="how-edge-line how-edge-line-v" />
            </div>
            <Reveal className="how-node how-node-keeper" index={3}>
              <span className="step-num">Trigger</span>
              <h3>Keeper or anyone</h3>
              <p>Calls executeSlice once a slice is due. The keeper does this automatically. Anyone can do the same.</p>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Lifecycle, light */}
      <section className="container" style={{ marginTop: 96 }} aria-labelledby="life-title">
        <h2 id="life-title">One order, start to finish</h2>
        <ol className="how-steps">
          <li>
            <span className="step-index">01</span>
            <div>
              <h3>Deposit and set the rules</h3>
              <p>
                One transaction sends the MON and records the slice size, interval and limit price. The contract checks each
                value before it accepts the order.
              </p>
            </div>
          </li>
          <li>
            <span className="step-index">02</span>
            <div>
              <h3>A slice comes due</h3>
              <p>When the interval passes, anyone can call executeSlice for the order. A keeper does this automatically.</p>
            </div>
          </li>
          <li>
            <span className="step-index">03</span>
            <div>
              <h3>Kuru fills it or the slice is skipped</h3>
              <p>
                The slice is a fill-or-kill market sell with minimum USDC set from your limit. If the book cannot meet it, the
                slice is skipped, the MON stays in the order, and the schedule moves on.
              </p>
            </div>
          </li>
          <li>
            <span className="step-index">04</span>
            <div>
              <h3>Withdraw or cancel</h3>
              <p>Withdraw USDC proceeds whenever you like. Cancel returns unsold MON and any unwithdrawn USDC to your wallet.</p>
            </div>
          </li>
        </ol>
      </section>

      {/* Guarantees and limits, light */}
      <section className="container" style={{ marginTop: 96 }} aria-labelledby="limits-title">
        <h2 id="limits-title">Guarantees and limits</h2>
        <div className="table-limits">
          <div className="card">
            <h3>What the contract enforces</h3>
            <ul>
              {ENFORCES.map((t) => (
                <li key={t}>
                  <CheckIcon size={16} />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card card-limits">
            <h3>What it does not do</h3>
            <ul>
              {LIMITS.map((t) => (
                <li key={t}>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Costs, light */}
      <section className="container" style={{ marginTop: 96 }} aria-labelledby="costs-title">
        <h2 id="costs-title">Costs</h2>
        <div className="costs-grid">
          <div className="card">
            <h3>Ebb fee</h3>
            <p>None. The contract takes no fee from the order or the proceeds.</p>
          </div>
          <div className="card">
            <h3>Kuru fees</h3>
            <p>
              Set by the Kuru market, not by Ebb. Check the current fee on{" "}
              <a className="ext-link" href={KURU_SITE_URL} target="_blank" rel="noreferrer">
                Kuru
              </a>{" "}
              before you size an order. <span className="sr-only">(opens in a new tab)</span>
            </p>
          </div>
          <div className="card">
            <h3>Gas on Monad</h3>
            <p>Each slice reserves 1.3M gas, and Monad charges the full limit. Keep some MON in the wallet to run slices.</p>
          </div>
        </div>
      </section>

      {/* FAQ, light */}
      <section className="container faq-wrap" aria-labelledby="faq-title">
        <div>
          <h2 id="faq-title">Questions</h2>
          <p className="small" style={{ marginTop: 12 }}>
            Short answers. The contract and its tests are the source.
          </p>
        </div>
        <div className="faq">
          {FAQ.map((item) => (
            <FaqItem key={item.q} question={item.q}>
              <p>{item.a}</p>
            </FaqItem>
          ))}
        </div>
      </section>

      {/* Sources */}
      <section className="container" style={{ marginTop: 96 }} aria-labelledby="sources-title">
        <h2 id="sources-title">Sources</h2>
        <div className="contract-links">
          <ButtonLink href={addressUrl(VAULT_ADDRESS)} target="_blank" rel="noreferrer" variant="tinted" size="md">
            EbbVault on MonadVision
          </ButtonLink>
          <ButtonLink href={addressUrl(KURU_BOOK)} target="_blank" rel="noreferrer" variant="tinted" size="md">
            Kuru MON/USDC book
          </ButtonLink>
          <ButtonLink href={GITHUB_URL} target="_blank" rel="noreferrer" variant="tinted" size="md">
            GitHub repository
          </ButtonLink>
          <ButtonLink href={TOKENOMICS_URL} target="_blank" rel="noreferrer" variant="tinted" size="md">
            MON tokenomics
          </ButtonLink>
        </div>
        <p className="small" style={{ marginTop: 16 }}>Links open in a new tab.</p>
      </section>
    </>
  );
}
