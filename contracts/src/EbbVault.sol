// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IKuruOrderBook} from "./interfaces/IKuruOrderBook.sol";

interface IERC20Minimal {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 value) external returns (bool);
}

/// @title EbbVault
/// @notice Sells MON into the Kuru MON/USDC orderbook in fixed slices on a schedule.
/// @dev No owner, no pause, no upgrade path. Funds move only to the order owner or to Kuru.
contract EbbVault {
    struct Order {
        address owner;
        uint128 totalSize;
        uint128 remaining;
        uint128 sliceSize;
        uint128 floorPrice;
        uint128 proceeds;
        uint128 sold;
        uint128 received;
        uint64 interval;
        uint64 nextExecAt;
        uint32 slicesDone;
        uint32 slicesSkipped;
        bool active;
    }

    /// @dev Wei per Kuru size unit (1 MON = 1e10 units).
    uint256 private constant SIZE_UNIT = 1e8;
    /// @dev amount (MON wei) * price (USDC per MON, 1e18) / 1e30 = USDC (6 decimals).
    uint256 private constant PRICE_SCALE = 1e30;
    /// @dev Gas forwarded to Kuru for one slice. A 20k MON sell measured ~205k on a mainnet fork.
    uint256 private constant KURU_CALL_GAS = 1_000_000;
    /// @dev Headroom so the caller cannot starve the Kuru call and force a skip.
    uint256 private constant GAS_RESERVE = 80_000;

    address public immutable book;
    address public immutable usdc;
    uint128 public immutable minSliceWei;

    mapping(uint256 => Order) public orders;
    mapping(address => uint256[]) public ordersOf;
    uint256 public nextOrderId = 1;

    uint256 private _status;

    event OrderCreated(
        uint256 indexed id,
        address indexed owner,
        uint128 total,
        uint128 sliceSize,
        uint64 interval,
        uint128 floorPrice
    );
    event SliceFilled(uint256 indexed id, uint128 monSold, uint128 usdcReceived, uint256 avgPriceE18, uint128 remaining);
    event SliceSkipped(uint256 indexed id, uint8 reasonCode);
    event OrderCancelled(uint256 indexed id, uint128 monReturned, uint128 usdcReturned);
    event ProceedsWithdrawn(uint256 indexed id, uint128 usdc);

    error NotOwner();
    error OrderNotActive();
    error SliceNotDue(uint64 nextExecAt);
    error SliceBelowMinimum();
    error SliceNotAligned();
    error TotalNotAligned();
    error TotalBelowSlice();
    error SizeTooLarge();
    error ZeroInterval();
    error ZeroFloor();
    error NothingToWithdraw();
    error TransferFailed();
    error Reentrancy();
    error UnexpectedEther();
    error FillBelowMinOut();
    error InsufficientGas();

    /// @dev Skip reason emitted when Kuru rejects a slice (fill-or-kill or floor breach).
    uint8 private constant REASON_KURU_REJECTED = 1;

    modifier nonReentrant() {
        if (_status == 2) revert Reentrancy();
        _status = 2;
        _;
        _status = 1;
    }

    constructor(address _book, address _usdc, uint128 _minSliceWei) {
        book = _book;
        usdc = _usdc;
        minSliceWei = _minSliceWei;
    }

    /// @notice Only the Kuru orderbook may send MON here (market sells never refund MON).
    receive() external payable {
        if (msg.sender != book) revert UnexpectedEther();
    }

    /// @notice Create a sell order. The MON sent is the total to sell.
    /// @param sliceSize MON wei sold per slice (at least minSliceWei, multiple of 1e8)
    /// @param interval Seconds between slices
    /// @param floorPrice Minimum USDC per MON, 1e18-scaled. Slices below it are skipped.
    /// @return id The new order id
    function createOrder(uint128 sliceSize, uint64 interval, uint128 floorPrice)
        external
        payable
        returns (uint256 id)
    {
        uint256 total = msg.value;
        if (sliceSize < minSliceWei) revert SliceBelowMinimum();
        if (sliceSize % SIZE_UNIT != 0) revert SliceNotAligned();
        if (total % SIZE_UNIT != 0) revert TotalNotAligned();
        if (total < sliceSize) revert TotalBelowSlice();
        if (total / SIZE_UNIT > type(uint96).max) revert SizeTooLarge();
        if (interval == 0) revert ZeroInterval();
        if (floorPrice == 0) revert ZeroFloor();

        id = nextOrderId++;
        Order storage o = orders[id];
        o.owner = msg.sender;
        o.totalSize = uint128(total);
        o.remaining = uint128(total);
        o.sliceSize = sliceSize;
        o.floorPrice = floorPrice;
        o.interval = interval;
        o.nextExecAt = uint64(block.timestamp);
        o.active = true;
        ordersOf[msg.sender].push(id);

        emit OrderCreated(id, msg.sender, uint128(total), sliceSize, interval, floorPrice);
    }

    /// @notice Sell the next slice of an order. Callable by anyone once the slice is due.
    /// @dev A slice that Kuru rejects is skipped: MON stays in the order and the schedule advances.
    function executeSlice(uint256 id) external nonReentrant {
        Order storage o = orders[id];
        if (!o.active) revert OrderNotActive();
        if (block.timestamp < o.nextExecAt) revert SliceNotDue(o.nextExecAt);

        uint128 remaining = o.remaining;
        uint128 amount = o.sliceSize < remaining ? o.sliceSize : remaining;
        // Do not leave a tail below the minimum slice. Take it all instead.
        if (remaining - amount < minSliceWei) amount = remaining;

        uint256 minOut = uint256(amount) * o.floorPrice / PRICE_SCALE;

        o.nextExecAt = uint64(block.timestamp) + o.interval;

        uint256 usdcBefore = IERC20Minimal(usdc).balanceOf(address(this));
        // Without this check a caller could send just enough gas for the Kuru call to run out,
        // turning every slice into a skip and stalling the order.
        if (gasleft() < KURU_CALL_GAS * 64 / 63 + GAS_RESERVE) revert InsufficientGas();
        try IKuruOrderBook(book).placeAndExecuteMarketSell{value: amount, gas: KURU_CALL_GAS}(
            uint96(amount / SIZE_UNIT), minOut, false, true
        ) returns (uint256) {
            uint256 received = IERC20Minimal(usdc).balanceOf(address(this)) - usdcBefore;
            if (received < minOut) revert FillBelowMinOut();

            o.remaining = remaining - amount;
            o.sold += amount;
            o.received += uint128(received);
            o.proceeds += uint128(received);
            o.slicesDone += 1;
            if (o.remaining == 0) o.active = false;

            emit SliceFilled(
                id, amount, uint128(received), received * PRICE_SCALE / amount, o.remaining
            );
        } catch {
            o.slicesSkipped += 1;
            emit SliceSkipped(id, REASON_KURU_REJECTED);
        }
    }

    /// @notice Cancel an active order. Returns unsold MON and any unwithdrawn USDC to the owner.
    function cancel(uint256 id) external nonReentrant {
        Order storage o = orders[id];
        if (o.owner != msg.sender) revert NotOwner();
        if (!o.active) revert OrderNotActive();

        uint128 monReturned = o.remaining;
        uint128 usdcReturned = o.proceeds;
        address to = o.owner;

        o.active = false;
        o.remaining = 0;
        o.proceeds = 0;

        emit OrderCancelled(id, monReturned, usdcReturned);

        _sendMon(to, monReturned);
        if (usdcReturned > 0) _sendUsdc(to, usdcReturned);
    }

    /// @notice Withdraw USDC proceeds accrued so far. Works while the order is active or closed.
    function withdrawProceeds(uint256 id) external nonReentrant {
        Order storage o = orders[id];
        if (o.owner != msg.sender) revert NotOwner();

        uint128 amount = o.proceeds;
        if (amount == 0) revert NothingToWithdraw();
        o.proceeds = 0;

        emit ProceedsWithdrawn(id, amount);
        _sendUsdc(msg.sender, amount);
    }

    function getOrder(uint256 id) external view returns (Order memory) {
        return orders[id];
    }

    function getOrdersOf(address account) external view returns (uint256[] memory) {
        return ordersOf[account];
    }

    function _sendMon(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function _sendUsdc(address to, uint256 amount) private {
        (bool ok, bytes memory data) = usdc.call(abi.encodeCall(IERC20Minimal.transfer, (to, amount)));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }
}
