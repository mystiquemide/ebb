import { txUrl, addressUrl } from "../lib/chain";
import { shortHash, shortAddress } from "../lib/format";

export const explorerLinkLabel = "Links open MonadVision in a new tab";

export function TxLink({ hash }: { hash: string }) {
  return (
    <a className="mono" href={txUrl(hash)} target="_blank" rel="noreferrer" aria-label={`Transaction ${hash} on MonadVision`}>
      {shortHash(hash)}
    </a>
  );
}

export function AddressLink({ address }: { address: string }) {
  return (
    <a className="mono" href={addressUrl(address)} target="_blank" rel="noreferrer" title={address}>
      {shortAddress(address)}
    </a>
  );
}
