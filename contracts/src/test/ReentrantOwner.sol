// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IEbbVaultOwnerOps {
    function createOrder(uint128 sliceSize, uint64 interval, uint128 floorPrice) external payable returns (uint256);
    function cancel(uint256 id) external;
    function withdrawProceeds(uint256 id) external;
}

/// @dev Test-only order owner. Its receive() re-enters the vault during cancel.
contract ReentrantOwner {
    IEbbVaultOwnerOps public immutable vault;
    bool public armed;
    uint256 public targetId;
    uint256 public reentryAttempts;
    bytes4 public lastReentryError;

    constructor(address vault_) {
        vault = IEbbVaultOwnerOps(vault_);
    }

    function open(uint128 sliceSize, uint64 interval, uint128 floorPrice) external payable returns (uint256) {
        return vault.createOrder{value: msg.value}(sliceSize, interval, floorPrice);
    }

    function cancelWithReentry(uint256 id) external {
        targetId = id;
        armed = true;
        vault.cancel(id);
        armed = false;
    }

    function cancelOrder(uint256 id) external {
        vault.cancel(id);
    }

    function withdraw(uint256 id) external {
        vault.withdrawProceeds(id);
    }

    receive() external payable {
        if (!armed) return;
        armed = false;
        reentryAttempts += 1;
        try vault.cancel(targetId) {} catch (bytes memory reason) {
            lastReentryError = bytes4(reason);
        }
        try vault.withdrawProceeds(targetId) {} catch (bytes memory reason) {
            lastReentryError = bytes4(reason);
        }
    }
}
