import { useState } from "react";
import { METAMASK_URL } from "../lib/chain";
import { friendlyError } from "../lib/errors";
import { shortAddress } from "../lib/format";
import { useWallet } from "../lib/wallet";
import { Button } from "./Button";

/** Wallet state for the header. tone matches the header surface behind it. */
export function WalletButton({ tone = "light" }: { tone?: "light" | "dark" }) {
  const w = useWallet();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const variantConnect = tone === "dark" ? "tinted-dark" : "tinted";

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (err) {
      setMessage(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (!w.hasWallet) {
    return (
      <span className="header-note">
        No wallet found.{" "}
        <a className="header-note-link" href={METAMASK_URL} target="_blank" rel="noreferrer">
          Install MetaMask
        </a>
        <span className="sr-only"> (opens in a new tab)</span>
      </span>
    );
  }

  if (!w.address) {
    return (
      <div className="stack" style={{ gap: 4, justifyItems: "end" }}>
        <Button variant={variantConnect} size="md" loading={busy || w.connecting} onClick={() => run(w.connect)}>
          {busy || w.connecting ? "Connecting..." : "Connect wallet"}
        </Button>
        {message && <span className="small" role="alert">{message}</span>}
      </div>
    );
  }

  if (!w.onMonad) {
    return (
      <div className="stack" style={{ gap: 4, justifyItems: "end" }}>
        <Button
          variant="danger-tinted"
          size="md"
          loading={busy}
          onClick={() =>
            run(async () => {
              await w.ensureReady();
            })
          }
        >
          {busy ? "Switching..." : "Switch to Monad"}
        </Button>
        {message && <span className="small" role="alert">{message}</span>}
      </div>
    );
  }

  return (
    <span className={`address-pill mono${tone === "dark" ? " address-pill-dark" : ""}`} title={w.address}>
      {shortAddress(w.address)}
    </span>
  );
}
