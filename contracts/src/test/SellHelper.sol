// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IKuruOrderBook} from "../interfaces/IKuruOrderBook.sol";

interface IERC20Min {
    function balanceOf(address) external view returns (uint256);
}

/// @dev Test-only caller used to observe how Kuru treats a contract taker.
contract SellHelper {
    event Sold(uint256 returned, uint256 usdcDelta);

    function sell(address book, address usdc, uint96 size, uint256 minOut, bool fok)
        external
        returns (uint256 returned, uint256 usdcDelta)
    {
        uint256 before = IERC20Min(usdc).balanceOf(address(this));
        returned = IKuruOrderBook(book).placeAndExecuteMarketSell{value: uint256(size) * 1e8}(size, minOut, false, fok);
        usdcDelta = IERC20Min(usdc).balanceOf(address(this)) - before;
        emit Sold(returned, usdcDelta);
    }

    receive() external payable {}
}
