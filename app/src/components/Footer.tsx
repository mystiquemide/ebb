import { AddressLink } from "./ExplorerLink";
import { CHAIN_ID, GITHUB_URL, KURU_BOOK, TOKENOMICS_URL, VAULT_ADDRESS, addressUrl } from "../lib/chain";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="stack" style={{ gap: 12, alignContent: "start" }}>
            <Logo />
            <p className="small" style={{ maxWidth: "36ch" }}>
              Sell size on Monad without moving the market. Not audited. Monad mainnet, chain {CHAIN_ID}.
            </p>
          </div>
          <div className="footer-cols">
            <nav className="footer-col" aria-label="Ebb">
              <h3>Ebb</h3>
              <ul>
                <li><a href="#/new">New order</a></li>
                <li><a href="#/orders">My orders</a></li>
                <li><a href="#/how-it-works">How it works</a></li>
              </ul>
            </nav>
            <nav className="footer-col" aria-label="Contracts and sources">
              <h3>Contracts and sources</h3>
              <ul>
                <li>
                  <a href={addressUrl(VAULT_ADDRESS)} target="_blank" rel="noreferrer">
                    EbbVault on MonadVision
                  </a>
                </li>
                <li>
                  <a href={addressUrl(KURU_BOOK)} target="_blank" rel="noreferrer">
                    Kuru MON/USDC book
                  </a>
                </li>
                <li>
                  <a href={TOKENOMICS_URL} target="_blank" rel="noreferrer">
                    MON tokenomics
                  </a>
                </li>
                <li>
                  <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                    GitHub repository
                  </a>
                </li>
              </ul>
              <span className="sr-only">Links open in a new tab.</span>
            </nav>
          </div>
        </div>
        <div className="footer-base">
          <span>
            Vault <AddressLink address={VAULT_ADDRESS} /> Kuru <AddressLink address={KURU_BOOK} />
          </span>
          <span>MIT licence</span>
        </div>
      </div>
    </footer>
  );
}
