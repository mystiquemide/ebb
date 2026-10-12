import { formatMon } from "../lib/format";

export interface TideSkip {
  /** Notch index the skipped attempt was for. */
  notch: number;
}

interface Props {
  planned: number;
  /** Size of each planned notch in wei. */
  sizes: bigint[];
  filled: number;
  /** Block number of each filled notch, in order. */
  filledBlocks: bigint[];
  skips: TideSkip[];
}

const LABEL_LIMIT = 12;

export function TideBar({ planned, sizes, filled, filledBlocks, skips }: Props) {
  const cols = { gridTemplateColumns: `repeat(${planned}, minmax(0, 1fr))` };
  const showLabels = planned <= LABEL_LIMIT;
  const skipsAt = new Map<number, number>();
  for (const s of skips) skipsAt.set(s.notch, (skipsAt.get(s.notch) ?? 0) + 1);
  const summary = `${filled} of ${planned} slices filled${skips.length ? `, ${skips.length} skipped attempts` : ""}`;

  return (
    <div className="tide" role="img" aria-label={summary}>
      <div className="tide-bar" style={cols}>
        {Array.from({ length: planned }, (_, i) => (
          <div
            key={i}
            className={i < filled ? "notch notch-filled" : "notch notch-pending"}
            title={`Slice ${i + 1}: ${formatMon(sizes[i] ?? 0n)} MON`}
          />
        ))}
      </div>
      {showLabels && (
        <div className="tide-labels mono" style={cols} aria-hidden="true">
          {Array.from({ length: planned }, (_, i) => (
            <span key={i}>{i < filled ? (filledBlocks[i] ?? 0n).toString() : ""}</span>
          ))}
        </div>
      )}
      {skips.length > 0 && (
        <div className="tide-skips" style={cols} aria-hidden="true">
          {Array.from({ length: planned }, (_, i) => {
            const n = skipsAt.get(i) ?? 0;
            return (
              <span key={i} className={n > 0 ? "skip-mark" : undefined}>
                {n > 1 ? `x${n}` : ""}
              </span>
            );
          })}
        </div>
      )}
      <p className="tide-legend small muted">
        <span className="legend-swatch legend-filled" /> filled
        <span className="legend-swatch legend-pending" /> pending
        {skips.length > 0 && (
          <>
            <span className="legend-swatch legend-skip" /> skipped, book below limit
          </>
        )}
      </p>
      <span className="sr-only">{summary}</span>
    </div>
  );
}
