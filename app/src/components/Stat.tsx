import type { ReactNode } from "react";
import { Skeleton } from "./Skeleton";

/**
 * One labelled number. value undefined means still loading (skeleton). null means unavailable.
 * A number is never shown until it is real.
 */
export function Stat({
  label,
  value,
  hint,
  unit,
}: {
  label: string;
  value: string | null | undefined;
  hint?: ReactNode;
  unit?: string;
}) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      {value === undefined ? (
        <Skeleton width="72%" height="1.2em" />
      ) : value === null ? (
        <span className="stat-value" style={{ fontSize: 16 }}>
          Unavailable
        </span>
      ) : (
        <span className="stat-value">
          {value}
          {unit ? <span style={{ fontSize: "0.6em", marginLeft: 6 }}>{unit}</span> : null}
        </span>
      )}
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}
