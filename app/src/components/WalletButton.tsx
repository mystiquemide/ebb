import { useState } from "react";
import { CHAIN_ID } from "../lib/chain";
import { friendlyError } from "../lib/errors";
import { shortAddress } from "../lib/format";
import { useWallet } from "../lib/wallet";

export function WalletButton() {
  const w = useWallet();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!w.hasWallet) {
    return <span className="muted small">No wallet found</span>;
  }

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

  if (!w.address) {
    return (
      <div className="wallet-slot">
        <button type="button" className="btn btn-ghost" disabled={busy || w.connecting} onClick={() => run(w.connect)}>
          {busy || w.connecting ? "Connecting..." : "Connect wallet"}
        </button>
        {message && <span className="inline-error small">{message}</span>}
      </div>
    );
  }

  if (!w.onMonad) {
    return (
      <div className="wallet-slot">
        <button
          type="button"
          className="btn btn-danger-outline"
          disabled={busy}
          onClick={() => run(async () => {
            await w.ensureReady();
          })}
        >
          {busy ? "Switching..." : `Switch to Monad (${CHAIN_ID})`}
        </button>
        {message && <span className="inline-error small">{message}</span>}
      </div>
    );
  }

  return <span className="wallet-address mono small" title={w.address}>{shortAddress(w.address)}</span>;
}
