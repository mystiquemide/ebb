import { useEffect, useState } from "react";
import { ButtonLink } from "../components/Button";
import { Notice } from "../components/Notice";
import { LiveDot } from "../components/LiveDot";
import { Reveal } from "../components/Reveal";
import { SectionHeader } from "../components/SectionHeader";
import { Stat } from "../components/Stat";
import { TideBar } from "../components/TideBar";
import { CheckIcon } from "../components/Icons";
import { Badge } from "../components/Badge";
import { VAULT_ADDRESS, KURU_SITE_URL, MONAD_SITE_URL, TOKENOMICS_URL, USDC_INFO_URL, addressUrl } from "../lib/chain";
import { estimateMarketSell, readMarket, type Market } from "../lib/book";
import { formatFixed, formatPrice } from "../lib/format";
import { useLoader } from "../lib/hooks";

const IMPACT_MON_WEI = 50_000n * 10n ** 18n;

export function Landing() {
  const market = useLoader<Market>(readMarket, [], { pollMs: 10_000 });
  const data = market.data;
  const value = <T,>(f: (d: Market) => T): T | null | undefined =>
    data ? f(data) : market.error ? null : undefined;

  const bidE18 = data?.bidE18 ?? null;
  const askE18 = data?.askE18 ?? null;
  const spreadE18 = bidE18 !== null && askE18 !== null ? askE18 - bidE18 : null;
  const spreadPct =
    spreadE18 !== null && bidE18 !== null && bidE18 > 0n ? formatFixed((spreadE18 * 10_000n) / bidE18, 2, 2, 2) : null;

  const impact = data ? estimateMarketSell(data.book, IMPACT_MON_WEI) : null;
  const belowBidPct =
    impact && impact.belowBidBps !== null ? formatFixed(BigInt(impact.belowBidBps), 2, 2, 2) : null;

  return (
    <>
      {/* Hero, light */}
      <section className="band band-hero" data-tone="dark" aria-labelledby="hero-title">
        <div className="container hero">
          <Reveal>
            <span className="eyebrow">
              <Badge>Built on Monad · Trades on Kuru</Badge>
            </span>
          </Reveal>
          <Reveal index={1}>
            <h1 id="hero-title">
              Sell size without <span className="gradient-word">moving</span> the market.
            </h1>
          </Reveal>
          <Reveal index={2}>
            <p className="hero-lede">
              Ebb sells a large MON position one slice at a time on Kuru's onchain order book. Every slice fills at or above
              your limit price, or it waits.
            </p>
          </Reveal>
          <Reveal index={3}>
            <div className="hero-actions">
              <ButtonLink href="#/new" variant="tide" size="lg">
                Start an order
              </ButtonLink>
              <ButtonLink href="#/how-it-works" variant="tinted" size="lg">
                How it works
              </ButtonLink>
            </div>
          </Reveal>
          <Reveal index={4}>
            <SampleTide />
          </Reveal>
        </div>
      </section>

      {/* Live market strip, light */}
      <section className="container market-section" aria-labelledby="market-title">
        <Reveal>
          <SectionHeader
            id="market-title"
            title="Kuru MON/USDC, right now"
            subhead="The book Ebb sells into. Read directly from the chain, not from a server."
            action={<LiveDot label="Live, every 10 s" />}
          />
        </Reveal>
        {market.error && !data && (
          <Notice tone="error" onRetry={market.reload}>
            Market data unavailable. {market.error}
          </Notice>
        )}
        <div className="market-grid">
          <Reveal index={0}>
            <div className="card">
              <Stat label="Best bid" value={value((d) => `${formatPrice(d.bidE18)} USDC`)} hint="USDC per MON" />
            </div>
          </Reveal>
          <Reveal index={1}>
            <div className="card">
              <Stat label="Best ask" value={value((d) => `${formatPrice(d.askE18)} USDC`)} hint="USDC per MON" />
            </div>
          </Reveal>
          <Reveal index={2}>
            <div className="card">
              <Stat
                label="Spread"
                value={data && spreadPct !== null ? `${spreadPct}%` : value(() => null)}
                hint={spreadE18 !== null ? `${formatPrice(spreadE18)} USDC` : undefined}
              />
            </div>
          </Reveal>
        </div>
        {data && (
          <p className="market-source">
            Read from Kuru on Monad, block {data.block.toString()}.
            {market.error ? " Showing the last good read. Refresh failed." : ""}
          </p>
        )}
      </section>

      {/* Built on */}
      <section className="container built-on" aria-labelledby="built-title">
        <Reveal>
          <h2 id="built-title" style={{ fontSize: 24, letterSpacing: "-0.02em" }}>
            Built on
          </h2>
        </Reveal>
        <div className="built-on-row">
          <Reveal index={0}>
            <a className="partner" href={MONAD_SITE_URL} target="_blank" rel="noreferrer">
              <img className="partner-logo" src="/logos/monad-wordmark.svg" alt="Monad" />
              <span className="partner-role">Chain, mainnet 143</span>
            </a>
          </Reveal>
          <Reveal index={1}>
            <a className="partner" href={KURU_SITE_URL} target="_blank" rel="noreferrer">
              <span className="partner-logo-row">
                <img className="partner-logo partner-logo-sm" src="/logos/kuru-icon.png" alt="" />
                <span className="partner-name">Kuru</span>
              </span>
              <span className="partner-role">Order book for MON/USDC</span>
            </a>
          </Reveal>
          <Reveal index={2}>
            <a className="partner" href={USDC_INFO_URL} target="_blank" rel="noreferrer">
              <span className="partner-logo-row">
                <img className="partner-logo partner-logo-sm" src="/logos/usdc-token.svg" alt="" />
                <span className="partner-name">USDC</span>
              </span>
              <span className="partner-role">Proceeds you withdraw</span>
            </a>
          </Reveal>
          <Reveal index={3}>
            <a className="partner" href={addressUrl(VAULT_ADDRESS)} target="_blank" rel="noreferrer">
              <span className="partner-name">MonadVision</span>
              <span className="partner-role">Explorer for every order and slice</span>
            </a>
          </Reveal>
        </div>
      </section>

      {/* The problem, dark, with live impact */}
      <section className="band band-dark" data-tone="dark" aria-labelledby="problem-title">
        <div className="container">
          <div className="problem-grid">
            <Reveal className="problem-copy">
              <h2 id="problem-title" className="headline-dark">
                One big order <span className="gradient-word">moves</span> the book for everyone.
              </h2>
              <p>
                At the one-year anniversary of launch, released team tokens equal about 10.7% of MON's initial supply. Unlocks
                begin in late November 2026.
              </p>
              <p>
                A single market sell takes whatever bids it reaches, and every holder sees the price fall with it. Ebb sells
                the same position in slices, each at or above a limit price you set.
              </p>
              <a className="source-link" href={TOKENOMICS_URL} target="_blank" rel="noreferrer">
                Source: MON tokenomics overview (opens in a new tab)
              </a>
            </Reveal>

            <Reveal index={1}>
              <div className="card-dark impact-panel" aria-live="polite">
                <h3>Selling 50,000 MON at once right now</h3>
                {market.error && !data && (
                  <Notice tone="error" onRetry={market.reload}>
                    Market data unavailable. {market.error}
                  </Notice>
                )}
                <div className="impact-figures">
                  <Stat
                    label="Average fill"
                    value={data ? (impact?.avgE18 != null ? `${formatPrice(impact.avgE18)} USDC` : "No bids") : value(() => null)}
                  />
                  <Stat
                    label="Below current bid"
                    value={data ? (belowBidPct !== null ? `${belowBidPct}%` : "-") : value(() => null)}
                  />
                </div>
                {impact && !impact.complete && (
                  <p className="impact-note">
                    The visible bids cover only {formatFixed(impact.filledWei, 18, 0, 0)} MON. The rest of this sell would not
                    fill.
                  </p>
                )}
                {impact && impact.lowestE18 !== null && (
                  <p className="impact-note">
                    The walk reaches down to {formatPrice(impact.lowestE18)} USDC per MON.
                  </p>
                )}
                {data && <p className="impact-note">Estimate from Kuru's bids at block {data.block.toString()}. Not a quote.</p>}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* How it works, light: breaks up the dark run */}
      <section className="band steps-light" aria-labelledby="how-title">
        <div className="container">
          <Reveal>
            <h2 id="how-title" style={{ fontSize: "clamp(36px, 4vw, 48px)" }}>
              Three steps. You stay in control.
            </h2>
          </Reveal>
          <div className="steps-grid">
            <Reveal index={0}>
              <article className="step-card">
                <span className="step-num">01</span>
                <h3>Deposit and set rules</h3>
                <p>Send the total MON with a slice size, an interval and a limit price. One transaction creates the order.</p>
              </article>
            </Reveal>
            <Reveal index={1}>
              <article className="step-card">
                <span className="step-num">02</span>
                <h3>Ebb sells one slice per interval</h3>
                <p>
                  Each slice is a fill-or-kill Kuru market sell. If the book is below your limit, that slice is skipped and the
                  schedule moves on.
                </p>
              </article>
            </Reveal>
            <Reveal index={2}>
              <article className="step-card">
                <span className="step-num">03</span>
                <h3>Withdraw or cancel any time</h3>
                <p>Take USDC proceeds whenever you like. Cancel to get back unsold MON and unwithdrawn USDC.</p>
              </article>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Guarantees, dark */}
      <section className="band band-dark" data-tone="dark" aria-labelledby="guarantee-title">
        <div className="container">
          <Reveal>
            <h2 id="guarantee-title" className="headline-dark" style={{ fontSize: "clamp(36px, 4vw, 48px)" }}>
              What the contract guarantees
            </h2>
          </Reveal>
          <ul className="guarantee-list">
            {[
              "Slices fill at or above your limit price, or not at all.",
              "Cancel any time. Unsold MON and unwithdrawn USDC go back to your wallet.",
              "No admin keys. No pause, no upgrade path. Funds move only to the order owner or into Kuru.",
              "Anyone can run a due slice, so no single operator can stall an order.",
            ].map((text, i) => (
              <Reveal as="li" key={text} index={i}>
                <CheckIcon size={20} />
                <span>{text}</span>
              </Reveal>
            ))}
          </ul>
          <p className="guarantee-note">
            The contract is not audited, and the limit price is the only price protection. Read the full limits on{" "}
            <a className="ext-link" href="#/how-it-works">
              How it works
            </a>
            .
          </p>
        </div>
      </section>

      {/* Closing, dark */}
      <section className="band band-brand closing" aria-labelledby="closing-title">
        <div className="container">
          <Reveal>
            <h2 id="closing-title">Let it ebb.</h2>
          </Reveal>
          <Reveal index={1}>
            <div className="closing-actions">
              <ButtonLink href="#/new" variant="light" size="lg">
                Start an order
              </ButtonLink>
              <ButtonLink
                href={addressUrl(VAULT_ADDRESS)}
                target="_blank"
                rel="noreferrer"
                variant="tinted-dark"
                size="lg"
              >
                View the contract
              </ButtonLink>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}

/** Sample sell bar that drains one notch every 2.5 s. Labelled as an illustration, not data. */
function SampleTide() {
  const total = 10;
  const [filled, setFilled] = useState(total);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const id = window.setInterval(() => {
      setFilled((f) => (f <= 0 ? total : f - 1));
    }, 2_500);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="hero-sample">
      <div className="hero-sample-head">
        <Badge>Illustration</Badge>
        <span>Sample order: 10 slices, not live data</span>
      </div>
      <TideBar mode="preview" planned={total} filled={filled} />
    </div>
  );
}
