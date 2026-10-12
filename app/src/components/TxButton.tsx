import { Button, type ButtonVariant } from "./Button";
import { TxLink } from "./ExplorerLink";

export type TxPhase = "idle" | "connecting" | "checking" | "confirm" | "mining";

const PHASE_TEXT: Record<Exclude<TxPhase, "idle">, string> = {
  connecting: "Connecting wallet...",
  checking: "Checking the transaction...",
  confirm: "Confirm in your wallet...",
  mining: "Waiting for Monad confirmation...",
};

/**
 * Button for one wallet transaction. Shows each step by name. While mining it links the hash.
 * The idle label is passed in, so each screen says what its action does.
 */
export function TxButton({
  phase,
  idleLabel,
  variant = "tide",
  size = "lg",
  block = true,
  disabled,
  hash,
  onClick,
  type = "button",
}: {
  phase: TxPhase;
  idleLabel: string;
  variant?: ButtonVariant;
  size?: "md" | "lg" | "sm";
  block?: boolean;
  disabled?: boolean;
  hash?: string | null;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  const busy = phase !== "idle";
  return (
    <div className="stack" style={{ gap: 10 }}>
      <Button
        type={type}
        variant={variant}
        size={size}
        block={block}
        loading={busy}
        disabled={disabled}
        onClick={onClick}
      >
        {busy ? PHASE_TEXT[phase as Exclude<TxPhase, "idle">] : idleLabel}
      </Button>
      {phase === "mining" && hash && (
        <p className="inline-tx small">
          Pending. <TxLink hash={hash} />
        </p>
      )}
    </div>
  );
}
