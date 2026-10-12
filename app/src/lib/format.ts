/** Truncates (never rounds up) a fixed-point bigint to at most maxDp decimals. */
export function formatFixed(value: bigint, decimals: number, maxDp: number, minDp = 0): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const scale = 10n ** BigInt(decimals - maxDp);
  const truncated = abs / scale;
  const base = 10n ** BigInt(maxDp);
  const intPart = (truncated / base).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  let frac = (truncated % base).toString().padStart(maxDp, "0").replace(/0+$/, "");
  if (frac.length < minDp) frac = frac.padEnd(minDp, "0");
  return `${negative ? "-" : ""}${intPart}${frac ? `.${frac}` : ""}`;
}

/** MON amounts: 0 to 2 decimals. */
export const formatMon = (wei: bigint): string => formatFixed(wei, 18, 2, 0);
/** USDC amounts (6 decimals): always 2 decimals. */
export const formatUsdc = (units: bigint): string => formatFixed(units, 6, 2, 2);
/** Prices (USDC per MON, 1e18 scale): always 6 decimals. */
export const formatPrice = (e18: bigint): string => formatFixed(e18, 18, 6, 6);

export function formatInt(n: number | bigint): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function shortHash(hash: string): string {
  return `${hash.slice(0, 8)}...${hash.slice(-4)}`;
}

/** Human duration such as "2 h 15 min" or "45 s". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min${s % 60 ? ` ${s % 60} s` : ""}`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${m % 60} min`;
  const d = Math.floor(h / 24);
  return `${d} d ${h % 24} h`;
}

/** Countdown as M:SS, or H:MM:SS past an hour. */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const pad = (n: number) => n.toString().padStart(2, "0");
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * Parses a decimal string into a fixed-point bigint.
 * Returns null for empty or malformed input, or more fraction digits than allowed.
 */
export function parseDecimal(input: string, decimals: number): bigint | null {
  const v = input.trim();
  if (!/^\d*\.?\d*$/.test(v) || v === "" || v === ".") return null;
  const [whole = "", frac = ""] = v.split(".");
  if (frac.length > decimals) return null;
  return BigInt(whole || "0") * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, "0") || "0");
}
