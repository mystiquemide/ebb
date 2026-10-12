// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test, console2} from "forge-std/Test.sol";
import {IKuruOrderBook} from "../src/interfaces/IKuruOrderBook.sol";

interface IUsdcBalance {
    function balanceOf(address account) external view returns (uint256);
}

/// @dev Stands in for the future EbbVault: a contract that is the msg.sender to Kuru.
contract SellHelper {
    IKuruOrderBook public immutable book;

    constructor(address _book) {
        book = IKuruOrderBook(_book);
    }

    receive() external payable {}

    function sell(uint96 size, uint256 minOut, bool fillOrKill, uint256 value) external returns (uint256 out) {
        out = book.placeAndExecuteMarketSell{value: value}(size, minOut, false, fillOrKill);
    }
}

contract KuruSpikeTest is Test {
    address constant BOOK = 0x065C9d28E428A0db40191a54d33d5b7c71a9C394;
    address constant USDC = 0x754704Bc059F8C67012fEd69BC8A327a5aafb603;

    uint96 constant SIZE_200_MON = uint96(200 * 1e10);

    SellHelper helper;
    IKuruOrderBook book;
    IUsdcBalance usdc;

    function setUp() public {
        vm.createSelectFork("https://rpc.monad.xyz");
        book = IKuruOrderBook(BOOK);
        usdc = IUsdcBalance(USDC);
        helper = new SellHelper(BOOK);
        vm.deal(address(helper), 1000 ether);
    }

    /// @dev Expected USDC (6 decimals) proceeds for 200 MON at the given 1e18-scaled bid.
    function _expectedUsdc6(uint256 bid) internal pure returns (uint256) {
        return (200 ether * bid) / 1e30;
    }

    function test_1_sellFromContract_creditsUsdcToCaller() public {
        (uint256 bid, uint256 ask) = book.bestBidAsk();
        console2.log("bestBidAsk bid (1e18):", bid);
        console2.log("bestBidAsk ask (1e18):", ask);
        console2.log("expected USDC6 at bid:", _expectedUsdc6(bid));

        uint256 usdcBefore = usdc.balanceOf(address(helper));
        uint256 monBefore = address(helper).balance;

        uint256 ret = helper.sell(SIZE_200_MON, 0, true, 200 ether);

        uint256 usdcAfter = usdc.balanceOf(address(helper));
        uint256 delta = usdcAfter - usdcBefore;

        console2.log("return value:", ret);
        console2.log("helper USDC delta (raw, 6 dec):", delta);
        console2.log("MON spent by helper (wei):", monBefore - address(helper).balance);
        console2.log("return == USDC delta:", ret == delta);

        assertGt(delta, 0, "no USDC credited to calling contract");
        assertEq(ret, delta, "return value != USDC delta");
    }

    function test_2_minOutTwiceExpected_reverts() public {
        (uint256 bid, ) = book.bestBidAsk();
        uint256 expected = _expectedUsdc6(bid);
        console2.log("expected USDC6:", expected);
        console2.log("minOut tried (2x expected, USDC6 units):", expected * 2);

        vm.expectRevert();
        helper.sell(SIZE_200_MON, expected * 2, true, 200 ether);
    }

    function test_3_minOut95PctExpected_succeeds() public {
        (uint256 bid, ) = book.bestBidAsk();
        uint256 expected = _expectedUsdc6(bid);
        uint256 minOut = (expected * 95) / 100;
        console2.log("expected USDC6:", expected);
        console2.log("minOut tried (95% expected, USDC6 units):", minOut);

        uint256 usdcBefore = usdc.balanceOf(address(helper));
        uint256 ret = helper.sell(SIZE_200_MON, minOut, true, 200 ether);
        uint256 delta = usdc.balanceOf(address(helper)) - usdcBefore;

        console2.log("return value:", ret);
        console2.log("USDC delta:", delta);
        assertGe(ret, minOut, "fill below minOut");
        assertEq(ret, delta, "return value != USDC delta");
    }

    function test_4_fillOrKill_insufficientLiquidity() public {
        uint96 hugeSize = uint96(50_000_000 * 1e10);
        vm.deal(address(helper), 50_000_000 ether);
        (uint256 bid, ) = book.bestBidAsk();
        console2.log("bid (1e18):", bid);
        console2.log("size tried (MON): 50,000,000");

        uint256 usdcBefore = usdc.balanceOf(address(helper));
        uint256 monBefore = address(helper).balance;

        try helper.sell(hugeSize, 0, true, 50_000_000 ether) returns (uint256 out) {
            console2.log("FOK huge sell SUCCEEDED, return:", out);
        } catch (bytes memory reason) {
            console2.log("FOK huge sell REVERTED, reason length:", reason.length);
        }

        console2.log("USDC delta after FOK attempt:", usdc.balanceOf(address(helper)) - usdcBefore);
        console2.log("MON balance change after FOK attempt (wei):", int256(address(helper).balance) - int256(monBefore));
    }

    function test_5_nonFillOrKill_insufficientLiquidity() public {
        uint96 hugeSize = uint96(50_000_000 * 1e10);
        vm.deal(address(helper), 50_000_000 ether);

        uint256 usdcBefore = usdc.balanceOf(address(helper));
        uint256 monBefore = address(helper).balance;

        try helper.sell(hugeSize, 0, false, 50_000_000 ether) returns (uint256 out) {
            console2.log("non-FOK huge sell SUCCEEDED, return:", out);
        } catch (bytes memory reason) {
            console2.log("non-FOK huge sell REVERTED, reason length:", reason.length);
        }

        console2.log("USDC delta after non-FOK attempt:", usdc.balanceOf(address(helper)) - usdcBefore);
        console2.log("MON balance change after non-FOK attempt (wei):", int256(address(helper).balance) - int256(monBefore));
    }
}
