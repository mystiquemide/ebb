require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-chai-matchers");

const MONAD_RPC = process.env.RPC_URL || "https://rpc.monad.xyz";

module.exports = {
  solidity: {
    version: "0.8.28",
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "cancun" },
  },
  paths: { sources: "./src", tests: "./test", cache: "./cache", artifacts: "./artifacts" },
  networks: {
    hardhat: {
      chainId: 143,
      forking: { url: process.env.FORK_RPC_URL || MONAD_RPC },
      chains: { 143: { hardforkHistory: { cancun: 0 } } },
    },
    localfork: {
      url: process.env.LOCALFORK_RPC_URL || "http://127.0.0.1:8555",
      chainId: 143,
    },
    monad: {
      url: MONAD_RPC,
      chainId: 143,
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
    },
  },
  mocha: { timeout: 600000 },
};
