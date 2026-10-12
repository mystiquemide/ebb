// Deploys EbbVault and records where it lives.
//
//   Mainnet:     npx hardhat run scripts/deploy.js --network monad
//                writes deployments/monad.json
//   Local fork:  FORK_RPC_URL=... npx hardhat run scripts/deploy.js --network hardhat
//                writes deployments/hardhat-fork.json (never touches monad.json)
//   Node:        npx hardhat run scripts/deploy.js --network localfork
//                writes deployments/localfork.json
const fs = require("node:fs");
const path = require("node:path");
const { ethers, network } = require("hardhat");

const BOOK = "0x065C9d28E428A0db40191a54d33d5b7c71a9C394";
const USDC = "0x754704Bc059F8C67012fEd69BC8A327a5aafb603";
const MIN_SLICE_WEI = ethers.parseEther("200");
const MONAD_CHAIN_ID = 143n;
const DEPLOY_DIR = path.join(__dirname, "..", "deployments");

function outputFor(networkName) {
  if (networkName === "monad") return path.join(DEPLOY_DIR, "monad.json");
  if (networkName === "hardhat") return path.join(DEPLOY_DIR, "hardhat-fork.json");
  return path.join(DEPLOY_DIR, `${networkName}.json`);
}

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error("No signer. Set PRIVATE_KEY in the environment for --network monad.");
  }

  const { chainId } = await ethers.provider.getNetwork();
  if (chainId !== MONAD_CHAIN_ID) {
    throw new Error(`Refusing to deploy: chainId is ${chainId}, expected ${MONAD_CHAIN_ID}.`);
  }

  const outFile = outputFor(network.name);
  if (network.name === "monad" && fs.existsSync(outFile)) {
    throw new Error(`${outFile} already exists. Delete it only if you intend to deploy a new EbbVault.`);
  }

  const Vault = await ethers.getContractFactory("EbbVault", deployer);
  const deployData = (await Vault.getDeployTransaction(BOOK, USDC, MIN_SLICE_WEI)).data;

  // Monad charges the full gas limit, so set a tight limit from the estimate.
  const estimate = await ethers.provider.estimateGas({ from: deployer.address, data: deployData });
  const gasLimit = (estimate * 120n) / 100n;

  console.log(`network:   ${network.name} (chain ${chainId})`);
  console.log(`deployer:  ${deployer.address}`);
  console.log(`gas:       estimate ${estimate}, limit ${gasLimit}`);

  const vault = await Vault.deploy(BOOK, USDC, MIN_SLICE_WEI, { gasLimit });
  const tx = vault.deploymentTransaction();
  console.log(`deploy tx: ${tx.hash}`);

  const receipt = await tx.wait();
  if (receipt.status !== 1) {
    throw new Error(`Deploy transaction ${tx.hash} reverted in block ${receipt.blockNumber}.`);
  }

  const address = await vault.getAddress();
  console.log(`address:   ${address}`);
  console.log(`block:     ${receipt.blockNumber}`);

  const record = {
    chainId: Number(chainId),
    address,
    txHash: tx.hash,
    blockNumber: receipt.blockNumber,
    deployedAt: new Date().toISOString(),
  };
  fs.mkdirSync(DEPLOY_DIR, { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + "\n");
  console.log(`wrote:     ${outFile}`);
}

main().catch((err) => {
  console.error(err.shortMessage || err.message || err);
  process.exitCode = 1;
});
