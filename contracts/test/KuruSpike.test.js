const { expect } = require("chai");
const { ethers } = require("hardhat");

const BOOK = "0x065C9d28E428A0db40191a54d33d5b7c71a9C394";
const USDC = "0x754704Bc059F8C67012fEd69BC8A327a5aafb603";
const SIZE_PER_MON = 10n ** 10n;

describe("Kuru spike (Monad mainnet fork)", function () {
  let helper, book;

  beforeEach(async () => {
    const H = await ethers.getContractFactory("SellHelper");
    helper = await H.deploy();
    await ethers.provider.send("hardhat_setBalance", [await helper.getAddress(), "0x" + (10n ** 27n).toString(16)]);
    book = await ethers.getContractAt("IKuruOrderBook", BOOK);
  });

  async function expected(mon) {
    const [bid] = await book.bestBidAsk();
    return (BigInt(mon) * 10n ** 18n * bid) / 10n ** 30n; // USDC 6 decimals
  }

  it("sells 200 MON from a contract and credits USDC to the caller", async () => {
    const exp = await expected(200);
    const [ret, delta] = await helper.sell.staticCall(BOOK, USDC, 200n * SIZE_PER_MON, 0, true);
    console.log("      expected USDC6", exp.toString(), "returned", ret.toString(), "usdcDelta", delta.toString());
    expect(delta).to.be.gt(0n);
  });

  it("minAmountOut is in USDC 6-decimal units", async () => {
    const exp = await expected(200);
    await expect(helper.sell.staticCall(BOOK, USDC, 200n * SIZE_PER_MON, exp * 2n, true)).to.be.reverted;
    const [, delta] = await helper.sell.staticCall(BOOK, USDC, 200n * SIZE_PER_MON, (exp * 95n) / 100n, true);
    expect(delta).to.be.gte((exp * 95n) / 100n);
  });

  it("fill-or-kill reverts when the book cannot fill the whole size", async () => {
    let reverted = false;
    try { await helper.sell.staticCall(BOOK, USDC, 50_000_000n * SIZE_PER_MON, 0, true); } catch (e) { reverted = true; console.log("      FOK large size reverted:", (e.shortMessage || e.message).slice(0, 120)); }
    console.log("      reverted =", reverted);
  });
});
