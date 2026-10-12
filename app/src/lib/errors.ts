const VAULT_ERRORS: Record<string, string> = {
  SliceBelowMinimum: "Slice must be at least 200 MON.",
  SliceNotAligned: "Slice size must be a multiple of 0.0000000001 MON.",
  TotalNotAligned: "Amount must be a multiple of 0.0000000001 MON.",
  TotalBelowSlice: "Amount must be at least one slice.",
  SizeTooLarge: "Amount is too large.",
  ZeroInterval: "Interval must be at least 1 second.",
  ZeroFloor: "Set a limit price.",
  SliceNotDue: "This slice is not due yet.",
  OrderNotActive: "This order is no longer active.",
  NotOwner: "Only the order owner can do this.",
  InsufficientGas: "Not enough gas for the slice. Try again.",
  NothingToWithdraw: "No USDC to withdraw yet.",
  TransferFailed: "A transfer failed. The order is unchanged.",
  FillBelowMinOut: "The fill came in below the limit price. Nothing was sold.",
  Reentrancy: "Another action on this order is still running. Try again.",
};

interface ErrorLike {
  name?: string;
  code?: number;
  shortMessage?: string;
  message?: string;
  cause?: unknown;
  data?: { errorName?: string };
}

function findErrorName(err: unknown, depth = 0): string | null {
  if (!err || typeof err !== "object" || depth > 6) return null;
  const e = err as ErrorLike;
  if (e.data && typeof e.data.errorName === "string" && VAULT_ERRORS[e.data.errorName]) {
    return e.data.errorName;
  }
  const text = `${e.shortMessage ?? ""} ${e.message ?? ""}`;
  for (const name of Object.keys(VAULT_ERRORS)) {
    if (text.includes(name)) return name;
  }
  return findErrorName(e.cause, depth + 1);
}

/** Turns wallet, RPC and contract errors into one line the user can act on. */
export function friendlyError(err: unknown): string {
  const e = (err ?? {}) as ErrorLike;
  if (e.code === 4001) return "Request cancelled in wallet. Nothing was sent.";
  const name = findErrorName(err);
  if (name) return VAULT_ERRORS[name];
  const text = `${e.shortMessage ?? ""} ${e.message ?? ""}`;
  if (/insufficient funds/i.test(text)) return "Not enough MON for the amount and gas.";
  if (/no wallet found/i.test(text)) return "No wallet found. Install an injected wallet such as MetaMask or Rabby.";
  if (e.name === "HttpRequestError" || /fetch|network|timeout|429|rate/i.test(text)) {
    return "Could not reach the Monad RPC. Retry in a moment.";
  }
  const firstLine = (e.shortMessage ?? e.message ?? "Something went wrong.").split("\n")[0];
  return firstLine.length > 160 ? `${firstLine.slice(0, 157)}...` : firstLine;
}
