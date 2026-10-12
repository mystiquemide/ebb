/**
 * Kuru MON/USDC book. getL2Book is not in Kuru's published interface. Its selector and return
 * layout were read from the deployed implementation (0x5e3446c6...) and checked against
 * bestBidAsk at the same block. It returns ABI-encoded bytes: a block word, then (price, size)
 * pairs for bids, a zero word, then (price, size) pairs for asks.
 */
export const kuruBookAbi = [
  {
    type: "function",
    name: "bestBidAsk",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "bid", type: "uint256" },
      { name: "ask", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "getL2Book",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes" }],
  },
] as const;
