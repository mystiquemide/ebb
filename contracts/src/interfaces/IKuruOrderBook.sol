// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Minimal interface for the Kuru MON/USDC orderbook on Monad mainnet.
/// @dev Base asset is native MON (18 decimals). Quote is USDC (6 decimals).
///      `_size` is in sizePrecision units (1e10 per MON, so 1 unit = 1e8 wei).
interface IKuruOrderBook {
    function placeAndExecuteMarketSell(
        uint96 _size,
        uint256 _minAmountOut,
        bool _isMargin,
        bool _isFillOrKill
    ) external payable returns (uint256);

    /// @return bid Best bid, USDC per MON scaled by 1e18
    /// @return ask Best ask, USDC per MON scaled by 1e18
    function bestBidAsk() external view returns (uint256 bid, uint256 ask);
}
