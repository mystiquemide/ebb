import type { ReactNode } from "react";
import { ErrorIcon, InfoIcon, WarningIcon, CheckIcon } from "./Icons";
import { Button } from "./Button";

export type NoticeTone = "info" | "warning" | "error" | "success";

/** Every notice carries text. Color and icon only reinforce it. */
export function Notice({
  tone = "info",
  children,
  onRetry,
  retryLabel = "Retry",
  className = "",
}: {
  tone?: NoticeTone;
  children: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}) {
  const icon =
    tone === "error" ? <ErrorIcon /> : tone === "warning" ? <WarningIcon /> : tone === "success" ? <CheckIcon size={18} /> : <InfoIcon />;
  return (
    <div
      className={`notice notice-${tone} ${className}`.trim()}
      role={tone === "error" ? "alert" : "status"}
    >
      {icon}
      <div className="notice-body">
        <div>{children}</div>
        {onRetry && (
          <Button variant="tinted" size="sm" className="notice-action" onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
