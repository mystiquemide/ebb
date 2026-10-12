import { useEffect, useRef, useState } from "react";
import { addressUrl, txUrl } from "../lib/chain";
import { shortAddress, shortHash } from "../lib/format";

export function TxLink({ hash }: { hash: string }) {
  return (
    <a className="mono ext-link" href={txUrl(hash)} target="_blank" rel="noreferrer">
      {shortHash(hash)}
      <span className="sr-only"> (opens MonadVision in a new tab)</span>
    </a>
  );
}

export function AddressLink({ address }: { address: string }) {
  return (
    <a className="mono ext-link" href={addressUrl(address)} target="_blank" rel="noreferrer" title={address}>
      {shortAddress(address)}
      <span className="sr-only"> (opens MonadVision in a new tab)</span>
    </a>
  );
}

/** Copies a value to the clipboard. Hidden when the browser has no clipboard API. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (typeof navigator === "undefined" || !navigator.clipboard) return null;

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button type="button" className="copy-btn" onClick={onCopy} aria-label={`Copy ${label}`}>
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
