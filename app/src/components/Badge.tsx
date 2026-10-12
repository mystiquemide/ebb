import type { ReactNode } from "react";
import { CheckIcon, CrossIcon, DotIcon } from "./Icons";

export type BadgeTone = "active" | "completed" | "cancelled" | "neutral";

/** Status badge. The icon is decorative; the label always carries the meaning. */
export function Badge({ tone = "neutral", dark = false, children }: { tone?: BadgeTone; dark?: boolean; children: ReactNode }) {
  const icon =
    tone === "active" ? <DotIcon /> : tone === "completed" ? <CheckIcon size={14} /> : tone === "cancelled" ? <CrossIcon /> : null;
  return (
    <span className={`badge${dark ? " badge-dark" : ""}${tone === "active" && !dark ? " badge-tide" : ""}`}>
      {icon}
      {children}
    </span>
  );
}
