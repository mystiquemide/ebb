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
] as const;
