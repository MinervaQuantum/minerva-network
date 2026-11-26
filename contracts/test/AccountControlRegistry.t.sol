// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "./Test.sol";
import {AccountControlRegistry} from "../src/AccountControlRegistry.sol";

contract AccountControlRegistryTest is Test {
    AccountControlRegistry internal registry;
    address internal constant ACCOUNT = 0x1234567890123456789012345678901234567890;

    function setUp() public {
        registry = new AccountControlRegistry();
    }

    /// The node reads these exact slots (core.ReadMinervaAccountControl). This
    /// test pins the layout so a Solidity refactor cannot silently break consensus.
    function testStorageLayoutMatchesNodeReader() public {
        vm.prank(ACCOUNT);
        registry.record(bytes32(uint256(0xabcd)), 1, 0x01020304);

        bytes32 base = keccak256(abi.encode(ACCOUNT, uint256(0)));
        assertEq(vm.load(address(registry), base), bytes32(uint256(0xabcd)));
        assertEq(
            vm.load(address(registry), bytes32(uint256(base) + 1)),
            bytes32(0x0000000000000000000000000000000000000000000000000000010102030401)
        );
    }

    function testOnlySenderWritesItsOwnRecordAndVersionIncreases() public {
        vm.prank(ACCOUNT);
        registry.record(bytes32(uint256(1)), 1, 0);

        AccountControlRegistry.Control memory control = registry.controlOf(ACCOUNT);
        assertTrue(control.exists);
        assertEq(uint256(control.policyVersion), 0);

        vm.prank(ACCOUNT);
        vm.expectRevert(abi.encodeWithSelector(AccountControlRegistry.PolicyVersionNotIncreasing.selector, uint32(0), uint32(0)));
        registry.record(bytes32(uint256(2)), 1, 0);

        vm.prank(ACCOUNT);
        registry.record(bytes32(uint256(2)), 1, 1);
        assertEq(registry.controlOf(ACCOUNT).commitment, bytes32(uint256(2)));

        // Another sender cannot touch ACCOUNT's record.
        registry.record(bytes32(uint256(3)), 1, 9);
        assertEq(registry.controlOf(ACCOUNT).commitment, bytes32(uint256(2)));
        assertEq(registry.controlOf(address(this)).commitment, bytes32(uint256(3)));
    }

    function testRejectsEmptyCommitmentAndZeroAlgorithm() public {
        vm.expectRevert(AccountControlRegistry.InvalidCommitment.selector);
        registry.record(bytes32(0), 1, 0);
        vm.expectRevert(AccountControlRegistry.InvalidAlgorithm.selector);
        registry.record(bytes32(uint256(1)), 0, 0);
    }

    /// The node reads device-key records from mapping slot 1 (core.ReadMinervaDeviceKey).
    function testDeviceKeyStorageLayoutMatchesNodeReader() public {
        vm.prank(ACCOUNT);
        registry.record(bytes32(uint256(0xabcd)), 1, 5);
        vm.prank(ACCOUNT);
        registry.recordDeviceKey(bytes32(uint256(0xbeef)), 1, true);

        bytes32 slot = keccak256(abi.encode(bytes32(uint256(0xbeef)), keccak256(abi.encode(ACCOUNT, uint256(1)))));
        // exists @25 | active @26 | enrolledVersion 5 @27..30 | algorithm 1 @31
        assertEq(vm.load(address(registry), slot), bytes32(uint256(0x01010000000501)));

        AccountControlRegistry.DeviceKey memory key = registry.deviceKeyOf(ACCOUNT, bytes32(uint256(0xbeef)));
        assertTrue(key.exists);
        assertTrue(key.active);
        assertEq(uint256(key.enrolledVersion), 5);

        vm.prank(ACCOUNT);
        registry.recordDeviceKey(bytes32(uint256(0xbeef)), 1, false);
        assertEq(vm.load(address(registry), slot), bytes32(uint256(0x01000000000501)));
        assertFalse(registry.deviceKeyOf(ACCOUNT, bytes32(uint256(0xbeef))).active);
    }

    function testRecordDeviceKeyRejectsControlKeyAndInvalidInput() public {
        vm.prank(ACCOUNT);
        registry.record(bytes32(uint256(0xabcd)), 1, 0);
        vm.prank(ACCOUNT);
        vm.expectRevert(AccountControlRegistry.DeviceKeyIsControlKey.selector);
        registry.recordDeviceKey(bytes32(uint256(0xabcd)), 1, true);
        vm.expectRevert(AccountControlRegistry.InvalidCommitment.selector);
        registry.recordDeviceKey(bytes32(0), 1, true);
        vm.expectRevert(AccountControlRegistry.InvalidAlgorithm.selector);
        registry.recordDeviceKey(bytes32(uint256(1)), 0, true);
        // Another sender's device set is separate.
        registry.recordDeviceKey(bytes32(uint256(0xabcd)), 1, true);
        assertFalse(registry.deviceKeyOf(ACCOUNT, bytes32(uint256(0xabcd))).exists);
        assertTrue(registry.deviceKeyOf(address(this), bytes32(uint256(0xabcd))).exists);
    }
}
