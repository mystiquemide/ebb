/** Placeholder bar shown while real data loads. Never shows a zero or a guess. */
export function Skeleton({ width = "100%", height }: { width?: string; height?: string }) {
  return <span className="skeleton" style={{ width, height }} aria-hidden="true" />;
}
