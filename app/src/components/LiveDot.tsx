/** Pulses only while the data it sits beside is genuinely polling. */
export function LiveDot({ label }: { label: string }) {
  return (
    <span className="live">
      <span className="live-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
