import { MIN_SLICE_WEI, MAX_UINT64, MAX_UINT96, SIZE_UNIT_WEI } from "./chain";

export interface SlicePlan {
  /** Number of slices the vault will execute. */
  count: number;
  /** Size of the final slice. It absorbs any tail below the minimum slice. */
  last: bigint;
}

/**
 * Mirrors EbbVault.executeSlice: full slices, and a remainder below
 * MIN_SLICE_WEI is folded into the last slice. Requires total >= slice > 0.
 */
export function slicePlan(total: bigint, slice: bigint): SlicePlan {
  const full = total / slice;
  const rem = total % slice;
  if (rem === 0n) return { count: Number(full), last: slice };
  if (rem < MIN_SLICE_WEI) return { count: Number(full), last: slice + rem };
  return { count: Number(full) + 1, last: rem };
}

export interface NewOrderInput {
  total: bigint | null;
  slice: bigint | null;
  interval: bigint | null;
  limitE18: bigint | null;
}

/** Same checks as EbbVault.createOrder, in the contract's order. Returns the first problem or null. */
export function validateNewOrder(input: NewOrderInput): string | null {
  const { total, slice, interval, limitE18 } = input;
  if (total === null) return "Enter an amount.";
  if (slice === null) return "Enter a slice size.";
  if (slice < MIN_SLICE_WEI) return "Slice must be at least 200 MON.";
  if (slice % SIZE_UNIT_WEI !== 0n) return "Slice size must be a multiple of 0.0000000001 MON.";
  if (total % SIZE_UNIT_WEI !== 0n) return "Amount must be a multiple of 0.0000000001 MON.";
  if (total < slice) return "Amount must be at least one slice.";
  if (total / SIZE_UNIT_WEI > MAX_UINT96) return "Amount is too large.";
  if (interval === null || interval < 1n || interval > MAX_UINT64) return "Interval must be at least 1 second.";
  if (limitE18 === null || limitE18 <= 0n) return "Set a limit price.";
  return null;
}
