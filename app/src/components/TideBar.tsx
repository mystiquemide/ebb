import { useEffect, useRef, useState, type MouseEvent } from "react";
import { formatMon } from "../lib/format";

export type TideMode = "order" | "preview" | "mini";

export interface TideBarProps {
  mode?: TideMode;
  /** Number of notches (planned slices). */
  planned: number;
  /** Size of each planned notch in wei. Used for captions and titles. */
  sizes?: bigint[];
  /** How many notches are filled, in order. */
  filled: number;
  /** Block number of each filled notch, in order. */
  filledBlocks?: bigint[];
  /** Notch index each skipped attempt was waiting on. Repeats count as more attempts. */
  skips?: number[];
}

/** Above this, block labels under each notch would be unreadable. */
const LABEL_LIMIT = 12;
/** Above this, per-notch skip marks are replaced by a count. */
const MARK_LIMIT = 120;

export function TideBar({ mode = "order", planned, sizes = [], filled, filledBlocks = [], skips = [] }: TideBarProps) {
  const count = Math.max(planned, 0);
  const cols = { gridTemplateColumns: `repeat(${Math.max(count, 1)}, minmax(0, 1fr))` };
  const [sel, setSel] = useState<number | null>(null);

  // Notches that filled since the last render animate in. The first render does not.
  const prevFilled = useRef(filled);
  const enterFrom = prevFilled.current;
  useEffect(() => {
    prevFilled.current = filled;
  }, [filled]);

  const skipCountAt = new Map<number, number>();
  for (const n of skips) skipCountAt.set(n, (skipCountAt.get(n) ?? 0) + 1);
  const skipTotal = skips.length;
  const summary = `${Math.min(filled, count)} of ${count} slices filled${skipTotal ? `, ${skipTotal} skipped ${skipTotal === 1 ? "attempt" : "attempts"}` : ""}`;
  const interactive = mode === "order" && count > 0;

  const onTrack = (e: MouseEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width === 0) return;
    const i = Math.min(count - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * count)));
    setSel(i);
  };

  const caption = (i: number): string => {
    const mon = sizes[i] !== undefined ? ` ${formatMon(sizes[i])} MON` : "";
    const status = i < filled ? "filled" : "pending";
    const block = i < filled && filledBlocks[i] !== undefined ? `, block ${filledBlocks[i].toString()}` : "";
    const skipped = skipCountAt.get(i) ?? 0;
    const skipNote = skipped
      ? ` ${skipped} skipped ${skipped === 1 ? "attempt" : "attempts"} before this slice (book below limit).`
      : "";
    return `Slice ${i + 1},${mon} ${status}${block}.${skipNote}`;
  };

  const showLabels = mode === "order" && count > 0 && count <= LABEL_LIMIT;
  const showMarks = mode === "order" && skipTotal > 0 && count <= MARK_LIMIT;

  return (
    <div className={`tide tide--${mode === "order" ? "dark" : "light"}`}>
      <div
        className={`tide-track${mode === "mini" ? " tide-track--mini" : ""}`}
        style={{ ...cols, cursor: interactive ? "pointer" : undefined }}
        role="img"
        aria-label={summary}
        onClick={onTrack}
      >
        {Array.from({ length: count }, (_, i) => {
          const isFilled = i < filled;
          const enter = isFilled && i >= enterFrom;
          const cls = ["notch", isFilled ? "notch-filled" : "", enter ? "notch-enter" : "", sel === i && interactive ? "notch-selected" : ""]
            .filter(Boolean)
            .join(" ");
          return <div key={i} className={cls} title={mode === "order" ? caption(i) : undefined} />;
        })}
      </div>

      {showLabels && (
        <div className="tide-labels tide-labels--wide mono" style={cols} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <span key={i}>{i < filled && filledBlocks[i] !== undefined ? filledBlocks[i].toString() : ""}</span>
          ))}
        </div>
      )}

      {showMarks && (
        <div className="tide-marks" style={cols} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => {
            const n = skipCountAt.get(i) ?? 0;
            return (
              <span key={i} className={n > 0 ? "skip-mark" : undefined}>
                {n > 1 ? `${n}x` : n === 1 ? "x" : ""}
              </span>
            );
          })}
        </div>
      )}

      {mode !== "mini" && (
        <div className="tide-legend">
          <span className="legend-item">
            <span className="legend-swatch legend-swatch-filled" aria-hidden="true" />
            Filled
          </span>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch-pending" aria-hidden="true" />
            Pending
          </span>
          {skipTotal > 0 && (
            <span className="legend-item">
              <span className="legend-swatch legend-swatch-skip" aria-hidden="true" />
              Skipped, book below limit
            </span>
          )}
        </div>
      )}

      {mode === "order" && (
        <p className="tide-caption" aria-live="polite">
          {sel !== null && sel < count ? caption(sel) : count > 0 ? "Tap a notch for its block and status." : ""}
        </p>
      )}
    </div>
  );
}
