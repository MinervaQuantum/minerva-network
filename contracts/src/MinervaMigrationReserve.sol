// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title MinervaMigrationReserve
/// @notice Holds the migration allocation (1,000,000 MRV on mainnet; see docs/05-supply-statement.md)
/// and pays it out through a one-way claim path:
///   - the controller (a PQ-controlled Minerva Account) sets one Merkle root over
///     (recipient, amount) leaves, once, with a claim deadline and the total it allocates;
///   - each leaf is claimable once and funds can only go to the recipient in the leaf;
///   - after the deadline the controller sweeps whatever is unclaimed to a named treasury.
/// Nothing claimed can flow back in as a claim; the ledger is `ledger()`.
/// @dev Storage slot 0 (`controller`) is written by the genesis installer. A zero controller
/// means no root can ever be set and the reserve is frozen.
contract MinervaMigrationReserve {
    address public controller; // slot 0, written at genesis
    bytes32 public claimRoot; // slot 1
    uint256 public totalAllocated; // slot 2
    uint256 public totalClaimed; // slot 3
    uint64 public claimDeadline; // slot 4
    uint256 public totalSwept; // slot 5
    mapping(bytes32 leaf => bool claimed) public claimedLeaf;

    event ClaimRootSet(bytes32 indexed root, uint256 totalAllocated, uint64 claimDeadline);
    event Claimed(address indexed recipient, uint256 amount, bytes32 indexed leaf);
    event Swept(address indexed to, uint256 amount);
    event ControllerTransferred(address indexed previous, address indexed next);

    error NotController();
    error RootAlreadySet();
    error RootNotSet();
    error InvalidRoot();
    error InvalidDeadline();
    error AllocationExceedsReserve(uint256 allocated, uint256 reserve);
    error AlreadyClaimed(bytes32 leaf);
    error InvalidProof();
    error ClaimsClosed();
    error ClaimsOpen();
    error TransferFailed();
    error ZeroAddress();

    modifier onlyController() {
        if (msg.sender != controller) revert NotController();
        _;
    }

    /// @notice Funding only (genesis balance or top-ups). Claims never deposit.
    receive() external payable {}

    /// @notice Publishes the snapshot once. `allocated` must be covered by the reserve balance.
    function setClaimRoot(bytes32 root, uint256 allocated, uint64 deadline) external onlyController {
        if (claimRoot != bytes32(0)) revert RootAlreadySet();
        if (root == bytes32(0)) revert InvalidRoot();
        if (deadline <= block.timestamp) revert InvalidDeadline();
        if (allocated > address(this).balance) revert AllocationExceedsReserve(allocated, address(this).balance);

        claimRoot = root;
        totalAllocated = allocated;
        claimDeadline = deadline;

        emit ClaimRootSet(root, allocated, deadline);
    }

    /// @notice Leaf = keccak256(keccak256(abi.encode(recipient, amount))) (double hash, no second preimage).
    function leafFor(address recipient, uint256 amount) public pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(recipient, amount))));
    }

    /// @notice Anyone may submit a proof; the funds go to the recipient in the leaf and nowhere else.
    function claim(address recipient, uint256 amount, bytes32[] calldata proof) external {
        if (claimRoot == bytes32(0)) revert RootNotSet();
        if (block.timestamp >= claimDeadline) revert ClaimsClosed();
        bytes32 leaf = leafFor(recipient, amount);
        if (claimedLeaf[leaf]) revert AlreadyClaimed(leaf);
        if (!_verify(proof, claimRoot, leaf)) revert InvalidProof();

        claimedLeaf[leaf] = true;
        totalClaimed += amount;
        if (totalClaimed > totalAllocated) revert AllocationExceedsReserve(totalClaimed, totalAllocated);

        (bool ok,) = recipient.call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit Claimed(recipient, amount, leaf);
    }

    /// @notice After the deadline the controller moves the remainder to the treasury.
    function sweepUnclaimed(address to) external onlyController {
        if (claimRoot == bytes32(0)) revert RootNotSet();
        if (block.timestamp < claimDeadline) revert ClaimsOpen();
        if (to == address(0)) revert ZeroAddress();

        uint256 amount = address(this).balance;
        totalSwept += amount;
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit Swept(to, amount);
    }

    function transferController(address next) external onlyController {
        if (next == address(0)) revert ZeroAddress();
        emit ControllerTransferred(controller, next);
        controller = next;
    }

    /// @notice reserve = balance; outstanding = allocated - claimed; swept = paid to the treasury.
    function ledger()
        external
        view
        returns (uint256 reserve, uint256 allocated, uint256 claimed, uint256 outstanding, uint256 swept)
    {
        reserve = address(this).balance;
        allocated = totalAllocated;
        claimed = totalClaimed;
        outstanding = allocated - claimed;
        swept = totalSwept;
    }

    function _verify(bytes32[] calldata proof, bytes32 root, bytes32 leaf) internal pure returns (bool) {
        bytes32 computed = leaf;
        for (uint256 i = 0; i < proof.length; i++) {
            bytes32 sibling = proof[i];
            computed = computed < sibling
                ? keccak256(abi.encodePacked(computed, sibling))
                : keccak256(abi.encodePacked(sibling, computed));
        }
        return computed == root;
    }
}
