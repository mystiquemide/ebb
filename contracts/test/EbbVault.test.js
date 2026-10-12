const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, setBalance } = require("@nomicfoundation/hardhat-network-helpers");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

const BOOK = "0x065C9d28E428A0db40191a54d33d5b7c71a9C394";
const USDC = "0x754704Bc059F8C67012fEd69BC8A327a5aafb603";
const MIN_SLICE = ethers.parseEther("200");
const INTERVAL = 30n;
const MON = (n) => ethers.parseEther(n.toString());

async function advance(seconds) {
  await ethers.provider.send("evm_increaseTime", [seconds]);
  await ethers.provider.send("evm_mine", []);
}

async function gasCost(receipt) {
  return receipt.gasUsed * receipt.gasPrice;
}

async function setup() {
  const [, seller, keeper, other] = await ethers.getSigners();
  await setBalance(seller.address, MON(100000));

  const Vault = await ethers.getContractFactory("EbbVault");
  const vault = await Vault.deploy(BOOK, USDC, MIN_SLICE);
  await vault.waitForDeployment();

  const book = await ethers.getContractAt("IKuruOrderBook", BOOK);
  const usdc = await ethers.getContractAt("IERC20Minimal", USDC);
  const [bid] = await book.bestBidAsk();
  const floor = (bid * 9n) / 10n;

  return { vault, book, usdc, seller, keeper, other, bid, floor };
}

async function createDefault(ctx, total = MON(1000), slice = MON(200), floor = ctx.floor) {
  await ctx.vault.connect(ctx.seller).createOrder(slice, INTERVAL, floor, { value: total });
  return (await ctx.vault.nextOrderId()) - 1n;
}

describe("EbbVault (Monad mainnet fork)", function () {
  it("creates an order, stores its fields and emits OrderCreated", async () => {
    const ctx = await loadFixture(setup);
    const { vault, seller, floor } = ctx;
    const total = MON(1000);
    const slice = MON(200);

    await expect(vault.connect(seller).createOrder(slice, INTERVAL, floor, { value: total }))
      .to.emit(vault, "OrderCreated")
      .withArgs(1n, seller.address, total, slice, INTERVAL, floor);

    const o = await vault.getOrder(1n);
    const block = await ethers.provider.getBlock("latest");
    expect(o.owner).to.equal(seller.address);
    expect(o.totalSize).to.equal(total);
    expect(o.remaining).to.equal(total);
    expect(o.sliceSize).to.equal(slice);
    expect(o.floorPrice).to.equal(floor);
    expect(o.interval).to.equal(INTERVAL);
    expect(o.nextExecAt).to.equal(block.timestamp);
    expect(o.active).to.equal(true);
    expect(o.proceeds).to.equal(0n);
    expect(await vault.nextOrderId()).to.equal(2n);
    expect(await vault.getOrdersOf(seller.address)).to.deep.equal([1n]);
    expect(await ethers.provider.getBalance(vault.target)).to.equal(total);
  });

  it("fills 200 MON slices, enforces the interval and runs the order to completion", async () => {
    const ctx = await loadFixture(setup);
    const { vault, usdc, keeper } = ctx;
    const total = MON(1000);
    const slice = MON(200);
    const id = await createDefault(ctx, total, slice);

    const monBefore = await ethers.provider.getBalance(vault.target);
    await expect(vault.connect(keeper).executeSlice(id))
      .to.emit(vault, "SliceFilled")
      .withArgs(id, slice, anyValue, anyValue, total - slice);

    let o = await vault.getOrder(id);
    expect(o.proceeds).to.be.gt(0n);
    expect(o.received).to.equal(o.proceeds);
    expect(o.remaining).to.equal(total - slice);
    expect(o.sold).to.equal(slice);
    expect(o.slicesDone).to.equal(1);
    expect(o.active).to.equal(true);
    // The vault gave up exactly one slice of MON, nothing came back from Kuru.
    expect(await ethers.provider.getBalance(vault.target)).to.equal(monBefore - slice);
    expect(await usdc.balanceOf(vault.target)).to.equal(o.proceeds);

    await expect(vault.connect(keeper).executeSlice(id)).to.be.revertedWithCustomError(vault, "SliceNotDue");

    for (let i = 2; i <= 5; i++) {
      await advance(Number(INTERVAL));
      const remainingBefore = (await vault.getOrder(id)).remaining;
      const expectedRemaining = remainingBefore - slice;
      await expect(vault.connect(keeper).executeSlice(id))
        .to.emit(vault, "SliceFilled")
        .withArgs(id, slice, anyValue, anyValue, expectedRemaining);
    }

    o = await vault.getOrder(id);
    expect(o.active).to.equal(false);
    expect(o.remaining).to.equal(0n);
    expect(o.sold).to.equal(total);
    expect(o.slicesDone).to.equal(5);
    expect(o.slicesSkipped).to.equal(0);
    expect(o.proceeds).to.equal(o.received);
    expect(await ethers.provider.getBalance(vault.target)).to.equal(0n);
    expect(await usdc.balanceOf(vault.target)).to.equal(o.proceeds);
    await expect(vault.connect(keeper).executeSlice(id)).to.be.revertedWithCustomError(vault, "OrderNotActive");
  });

  it("skips slices when the book is below the limit and keeps MON in the order", async () => {
    const ctx = await loadFixture(setup);
    const { vault, bid, keeper } = ctx;
    const total = MON(1000);
    const id = await createDefault(ctx, total, MON(200), bid * 2n);

    const monBefore = await ethers.provider.getBalance(vault.target);
    const tx = await vault.connect(keeper).executeSlice(id);
    await expect(tx).to.emit(vault, "SliceSkipped").withArgs(id, 1);
    await expect(tx).to.not.emit(vault, "SliceFilled");

    const receipt = await tx.wait();
    const block = await ethers.provider.getBlock(receipt.blockNumber);
    const o = await vault.getOrder(id);
    expect(o.remaining).to.equal(total);
    expect(o.proceeds).to.equal(0n);
    expect(o.slicesDone).to.equal(0);
    expect(o.slicesSkipped).to.equal(1);
    expect(o.active).to.equal(true);
    expect(o.nextExecAt).to.equal(BigInt(block.timestamp) + INTERVAL);
    expect(await ethers.provider.getBalance(vault.target)).to.equal(monBefore);
  });

  it("lets the owner cancel mid-order and returns remaining MON and USDC proceeds", async () => {
    const ctx = await loadFixture(setup);
    const { vault, usdc, seller, keeper, other } = ctx;
    const total = MON(1000);
    const id = await createDefault(ctx, total);
    await vault.connect(keeper).executeSlice(id);

    const o1 = await vault.getOrder(id);
    const proceeds = o1.proceeds;
    const remaining = o1.remaining;
    expect(remaining).to.equal(total - MON(200));

    await expect(vault.connect(other).cancel(id)).to.be.revertedWithCustomError(vault, "NotOwner");

    const monBefore = await ethers.provider.getBalance(seller.address);
    const usdcBefore = await usdc.balanceOf(seller.address);

    const tx = await vault.connect(seller).cancel(id);
    await expect(tx).to.emit(vault, "OrderCancelled").withArgs(id, remaining, proceeds);
    const receipt = await tx.wait();

    const monAfter = await ethers.provider.getBalance(seller.address);
    const usdcAfter = await usdc.balanceOf(seller.address);
    expect(monAfter - monBefore + (await gasCost(receipt))).to.equal(remaining);
    expect(usdcAfter - usdcBefore).to.equal(proceeds);

    const o = await vault.getOrder(id);
    expect(o.active).to.equal(false);
    expect(o.remaining).to.equal(0n);
    expect(o.proceeds).to.equal(0n);
    expect(await ethers.provider.getBalance(vault.target)).to.equal(0n);

    await expect(vault.connect(seller).cancel(id)).to.be.revertedWithCustomError(vault, "OrderNotActive");
  });

  it("lets the owner withdraw USDC proceeds mid-order and rejects a second empty withdrawal", async () => {
    const ctx = await loadFixture(setup);
    const { vault, usdc, seller, keeper, other } = ctx;
    const total = MON(1000);
    const id = await createDefault(ctx, total);
    await vault.connect(keeper).executeSlice(id);

    const { proceeds } = await vault.getOrder(id);
    await expect(vault.connect(other).withdrawProceeds(id)).to.be.revertedWithCustomError(vault, "NotOwner");

    const usdcBefore = await usdc.balanceOf(seller.address);
    await expect(vault.connect(seller).withdrawProceeds(id))
      .to.emit(vault, "ProceedsWithdrawn")
      .withArgs(id, proceeds);
    expect((await usdc.balanceOf(seller.address)) - usdcBefore).to.equal(proceeds);

    const o = await vault.getOrder(id);
    expect(o.proceeds).to.equal(0n);
    expect(o.active).to.equal(true);
    expect(o.remaining).to.equal(total - MON(200));

    await expect(vault.connect(seller).withdrawProceeds(id)).to.be.revertedWithCustomError(
      vault,
      "NothingToWithdraw"
    );
  });

  it("merges a sub-minimum tail into the last slice (500 MON in 200 + 300)", async () => {
    const ctx = await loadFixture(setup);
    const { vault, keeper } = ctx;
    const id = await createDefault(ctx, MON(500), MON(200));

    await expect(vault.connect(keeper).executeSlice(id))
      .to.emit(vault, "SliceFilled")
      .withArgs(id, MON(200), anyValue, anyValue, MON(300));

    await advance(Number(INTERVAL));

    await expect(vault.connect(keeper).executeSlice(id))
      .to.emit(vault, "SliceFilled")
      .withArgs(id, MON(300), anyValue, anyValue, 0n);

    const o = await vault.getOrder(id);
    expect(o.active).to.equal(false);
    expect(o.slicesDone).to.equal(2);
    expect(o.sold).to.equal(MON(500));
  });

  it("rejects invalid order parameters", async () => {
    const ctx = await loadFixture(setup);
    const { vault, seller, floor } = ctx;
    const create = (slice, interval, price, value) =>
      vault.connect(seller).createOrder(slice, interval, price, { value });

    await expect(create(MON(199), INTERVAL, floor, MON(1000))).to.be.revertedWithCustomError(
      vault,
      "SliceBelowMinimum"
    );
    await expect(create(MON(200) + 1n, INTERVAL, floor, MON(1000))).to.be.revertedWithCustomError(
      vault,
      "SliceNotAligned"
    );
    await expect(create(MON(200), INTERVAL, floor, MON(1000) + 1n)).to.be.revertedWithCustomError(
      vault,
      "TotalNotAligned"
    );
    await expect(create(MON(200), INTERVAL, floor, MON(100))).to.be.revertedWithCustomError(
      vault,
      "TotalBelowSlice"
    );
    await expect(create(MON(200), 0, floor, MON(1000))).to.be.revertedWithCustomError(vault, "ZeroInterval");
    await expect(create(MON(200), INTERVAL, 0, MON(1000))).to.be.revertedWithCustomError(vault, "ZeroFloor");
  });

  it("rejects a gas-starved executeSlice instead of skipping the slice", async () => {
    const ctx = await loadFixture(setup);
    const { vault, other } = ctx;
    const id = await createDefault(ctx);

    await expect(vault.connect(other).executeSlice(id, { gasLimit: 400_000 }))
      .to.be.revertedWithCustomError(vault, "InsufficientGas");
    const o = await vault.getOrder(id);
    expect(o.slicesSkipped).to.equal(0n);
    expect(o.remaining).to.equal(MON(1000));
  });

  it("rejects MON sent directly to the vault", async () => {
    const { vault, other } = await loadFixture(setup);
    await expect(other.sendTransaction({ to: await vault.getAddress(), value: MON(1) }))
      .to.be.revertedWithCustomError(vault, "UnexpectedEther");
  });

  it("lets any account execute a due slice", async () => {
    const ctx = await loadFixture(setup);
    const { vault, other, seller } = ctx;
    const id = await createDefault(ctx);

    await expect(vault.connect(other).executeSlice(id))
      .to.emit(vault, "SliceFilled")
      .withArgs(id, MON(200), anyValue, anyValue, MON(800));
    expect((await vault.getOrder(id)).owner).to.equal(seller.address);
  });

  it("does not let a malicious owner re-enter cancel or withdraw from its receive() hook", async () => {
    const ctx = await loadFixture(setup);
    const { vault, usdc, keeper, floor } = ctx;
    const total = MON(1000);
    const slice = MON(200);

    const Attacker = await ethers.getContractFactory("ReentrantOwner");
    const attacker = await Attacker.deploy(vault.target);
    await attacker.waitForDeployment();

    await attacker.open(slice, INTERVAL, floor, { value: total });
    const id = 1n;
    await vault.connect(keeper).executeSlice(id);

    const { remaining, proceeds } = await vault.getOrder(id);
    const monBefore = await ethers.provider.getBalance(attacker.target);
    const usdcBefore = await usdc.balanceOf(attacker.target);

    await attacker.cancelWithReentry(id);

    expect(await attacker.reentryAttempts()).to.equal(1n);
    expect(await attacker.lastReentryError()).to.equal(ethers.id("Reentrancy()").slice(0, 10));
    expect((await ethers.provider.getBalance(attacker.target)) - monBefore).to.equal(remaining);
    expect((await usdc.balanceOf(attacker.target)) - usdcBefore).to.equal(proceeds);

    const o = await vault.getOrder(id);
    expect(o.active).to.equal(false);
    expect(o.remaining).to.equal(0n);
    expect(o.proceeds).to.equal(0n);

    await expect(attacker.withdraw(id)).to.be.revertedWithCustomError(vault, "NothingToWithdraw");
    await expect(attacker.cancelOrder(id)).to.be.revertedWithCustomError(vault, "OrderNotActive");
  });
});
