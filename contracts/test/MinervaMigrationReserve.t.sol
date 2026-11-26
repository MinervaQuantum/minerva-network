// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "./Test.sol";
import {MinervaMigrationReserve} from "../src/MinervaMigrationReserve.sol";

contract MinervaMigrationReserveTest is Test {
    MinervaMigrationReserve internal reserve;
    address internal constant CONTROLLER = address(0xC0A7);
    address internal constant TREASURY = address(0x7AEA);
    address internal constant ALICE = address(0xA11CE);
    address internal constant BOB = address(0xB0B);
    address internal constant CAROL = address(0xCA501);

    bytes32 internal leafA;
    bytes32 internal leafB;
    bytes32 internal leafC;
    bytes32 internal root;

    function hashPair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b ? keccak256(abi.encodePacked(a, b)) : keccak256(abi.encodePacked(b, a));
    }

    function setUp() public {
        reserve = new MinervaMigrationReserve();
        // The genesis installer writes the controller into slot 0; mirror that.
        vm.store(address(reserve), bytes32(0), bytes32(uint256(uint160(CONTROLLER))));
        vm.deal(address(reserve), 1_000_000 ether);

        leafA = reserve.leafFor(ALICE, 600_000 ether);
        leafB = reserve.leafFor(BOB, 300_000 ether);
        leafC = reserve.leafFor(CAROL, 100_000 ether);
        // Three leaves: root = hash(hash(A,B), C) with sorted pairs, as the TypeScript builder does.
        root = hashPair(hashPair(leafA, leafB), leafC);
    }

    function proofA() internal view returns (bytes32[] memory proof) {
        proof = new bytes32[](2);
        proof[0] = leafB;
        proof[1] = leafC;
    }

    function proofC() internal view returns (bytes32[] memory proof) {
        proof = new bytes32[](1);
        proof[0] = hashPair(leafA, leafB);
    }

    function testControllerIsReadFromSlotZero() public view {
        assertEq(reserve.controller(), CONTROLLER);
        assertEq(vm.load(address(reserve), bytes32(0)), bytes32(uint256(uint160(CONTROLLER))));
    }

    function testOnlyControllerSetsRootOnce() public {
        vm.expectRevert(MinervaMigrationReserve.NotController.selector);
        reserve.setClaimRoot(root, 1_000_000 ether, uint64(block.timestamp + 30 days));

        vm.prank(CONTROLLER);
        vm.expectRevert(abi.encodeWithSelector(MinervaMigrationReserve.AllocationExceedsReserve.selector, 1_000_001 ether, 1_000_000 ether));
        reserve.setClaimRoot(root, 1_000_001 ether, uint64(block.timestamp + 30 days));

        vm.prank(CONTROLLER);
        vm.expectRevert(MinervaMigrationReserve.InvalidDeadline.selector);
        reserve.setClaimRoot(root, 1_000_000 ether, uint64(block.timestamp));

        vm.prank(CONTROLLER);
        reserve.setClaimRoot(root, 1_000_000 ether, uint64(block.timestamp + 30 days));
        assertEq(reserve.claimRoot(), root);

        vm.prank(CONTROLLER);
        vm.expectRevert(MinervaMigrationReserve.RootAlreadySet.selector);
        reserve.setClaimRoot(root, 1_000_000 ether, uint64(block.timestamp + 30 days));
    }

    function testClaimIsOneWayAndOnce() public {
        bytes32[] memory proof = proofA();
        vm.expectRevert(MinervaMigrationReserve.RootNotSet.selector);
        reserve.claim(ALICE, 600_000 ether, proof);

        vm.prank(CONTROLLER);
        reserve.setClaimRoot(root, 1_000_000 ether, uint64(block.timestamp + 30 days));

        // Anyone can submit the proof; the funds go to Alice regardless of the caller.
        vm.prank(BOB);
        reserve.claim(ALICE, 600_000 ether, proof);
        assertEq(ALICE.balance, 600_000 ether);

        (uint256 res, uint256 allocated, uint256 claimed, uint256 outstanding, uint256 swept) = reserve.ledger();
        assertEq(res, 400_000 ether);
        assertEq(allocated, 1_000_000 ether);
        assertEq(claimed, 600_000 ether);
        assertEq(outstanding, 400_000 ether);
        assertEq(swept, 0);

        vm.expectRevert(abi.encodeWithSelector(MinervaMigrationReserve.AlreadyClaimed.selector, leafA));
        reserve.claim(ALICE, 600_000 ether, proof);

        // Wrong amount, wrong recipient or a borrowed proof: refused.
        vm.expectRevert(MinervaMigrationReserve.InvalidProof.selector);
        reserve.claim(ALICE, 600_001 ether, proof);
        vm.expectRevert(MinervaMigrationReserve.InvalidProof.selector);
        reserve.claim(BOB, 600_000 ether, proof);
        bytes32[] memory proofForC = proofC();
        vm.expectRevert(MinervaMigrationReserve.InvalidProof.selector);
        reserve.claim(BOB, 100_000 ether, proofForC);
        reserve.claim(CAROL, 100_000 ether, proofForC);
        assertEq(CAROL.balance, 100_000 ether);
    }

    function testSweepOnlyAfterDeadlineAndClaimsCloseThen() public {
        vm.prank(CONTROLLER);
        reserve.setClaimRoot(root, 1_000_000 ether, uint64(block.timestamp + 30 days));
        bytes32[] memory proof = proofA();
        reserve.claim(ALICE, 600_000 ether, proof);

        vm.prank(CONTROLLER);
        vm.expectRevert(MinervaMigrationReserve.ClaimsOpen.selector);
        reserve.sweepUnclaimed(TREASURY);

        vm.warp(block.timestamp + 30 days);
        bytes32[] memory proofForC = proofC();
        vm.expectRevert(MinervaMigrationReserve.ClaimsClosed.selector);
        reserve.claim(CAROL, 100_000 ether, proofForC);

        vm.expectRevert(MinervaMigrationReserve.NotController.selector);
        reserve.sweepUnclaimed(TREASURY);
        vm.prank(CONTROLLER);
        vm.expectRevert(MinervaMigrationReserve.ZeroAddress.selector);
        reserve.sweepUnclaimed(address(0));

        vm.prank(CONTROLLER);
        reserve.sweepUnclaimed(TREASURY);
        assertEq(TREASURY.balance, 400_000 ether);
        assertEq(address(reserve).balance, 0);
        (,,,, uint256 swept) = reserve.ledger();
        assertEq(swept, 400_000 ether);
    }

    function testControllerTransfer() public {
        vm.expectRevert(MinervaMigrationReserve.NotController.selector);
        reserve.transferController(TREASURY);
        vm.prank(CONTROLLER);
        vm.expectRevert(MinervaMigrationReserve.ZeroAddress.selector);
        reserve.transferController(address(0));
        vm.prank(CONTROLLER);
        reserve.transferController(TREASURY);
        assertEq(reserve.controller(), TREASURY);
    }

    function testFrozenWithoutController() public {
        MinervaMigrationReserve frozen = new MinervaMigrationReserve();
        vm.deal(address(frozen), 1 ether);
        vm.expectRevert(MinervaMigrationReserve.NotController.selector);
        frozen.setClaimRoot(root, 1 ether, uint64(block.timestamp + 1 days));
    }
}
