// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "./Test.sol";
import {MockTxContext, Receiver} from "./MinervaAccount.t.sol";
import {AccountControlRegistry} from "../src/AccountControlRegistry.sol";
import {AccountReadinessRegistry} from "../src/AccountReadinessRegistry.sol";
import {MinervaHashLadderAccount} from "../src/MinervaHashLadderAccount.sol";
import {MinervaHashLadderAccountFactory} from "../src/MinervaHashLadderAccountFactory.sol";
import {SecurityModeRegistry} from "../src/SecurityModeRegistry.sol";
import {HashLadderFactoryRuntime} from "./generated/HashLadderFactoryRuntime.sol";

contract MinervaHashLadderAccountTest is Test {
    address internal constant ACCOUNT_CONTROL_REGISTRY = 0x0000000000000000000000000000000000000204;
    address internal constant MINERVA_TX_CONTEXT = 0x0000000000000000000000000000000000004D01;

    // 64-byte MHL-1 public key followed by startNonce (uint64 big-endian).
    bytes internal constant KEY0 =
        hex"11111111111111111111111111111111111111111111111111111111111111112222222222222222222222222222222222222222222222222222222222222222"
        hex"0000000000000000";
    bytes internal constant KEY1 =
        hex"33333333333333333333333333333333333333333333333333333333333333334444444444444444444444444444444444444444444444444444444444444444"
        hex"0000000000000007";
    bytes internal constant DEVICE_KEY = hex"0d0e0f";

    MinervaHashLadderAccountFactory internal factory;
    MinervaHashLadderAccount internal account;
    Receiver internal receiver;

    function setUp() public {
        vm.etch(ACCOUNT_CONTROL_REGISTRY, address(new AccountControlRegistry()).code);
        vm.etch(MINERVA_TX_CONTEXT, address(new MockTxContext()).code);
        factory = new MinervaHashLadderAccountFactory(address(new SecurityModeRegistry()), address(new AccountReadinessRegistry()));
        receiver = new Receiver();

        address predicted = factory.getAddress(bytes32("salt"), KEY0);
        address deployed = factory.createAccount(bytes32("salt"), KEY0);
        assertEq(deployed, predicted);
        account = MinervaHashLadderAccount(payable(deployed));
        vm.deal(address(account), 10 ether);
    }

    function _signedBy(bytes32 signer) internal {
        MockTxContext(MINERVA_TX_CONTEXT).set(address(account), signer, account.policyVersion());
    }

    function _control() internal view returns (bytes32 commitment, uint8 algorithm, uint32 policyVersion, bool exists) {
        AccountControlRegistry.Control memory c = AccountControlRegistry(ACCOUNT_CONTROL_REGISTRY).controlOf(address(account));
        return (c.commitment, c.algorithm, c.policyVersion, c.exists);
    }

    function testCreationRecordsAlgorithmTwo() public {
        (bytes32 commitment, uint8 algorithm, uint32 policyVersion, bool exists) = _control();
        assertTrue(exists);
        assertEq(commitment, keccak256(KEY0));
        assertEq(uint256(algorithm), 2);
        assertEq(uint256(policyVersion), 0);
        assertEq(uint256(account.keyStartNonce()), 0);
        assertEq(account.pqPublicKeyCommitment(), keccak256(KEY0));
    }

    function testCreateIsIdempotent() public {
        assertEq(factory.createAccount(bytes32("salt"), KEY0), address(account));
    }

    function testRejectsWrongKeyLength() public {
        vm.expectRevert(abi.encodeWithSelector(MinervaHashLadderAccount.InvalidKeyLength.selector, uint256(64)));
        factory.createAccount(bytes32("other"), hex"11111111111111111111111111111111111111111111111111111111111111112222222222222222222222222222222222222222222222222222222222222222");
    }

    function testControlKeyExecutes() public {
        _signedBy(keccak256(KEY0));
        vm.prank(address(account));
        account.executeNative(address(receiver), 1 ether, "");
        assertEq(address(receiver).balance, 1 ether);
    }

    function testExecuteOnlyFromNativePath() public {
        _signedBy(keccak256(KEY0));
        vm.expectRevert(MinervaHashLadderAccount.OnlyNativePath.selector);
        account.executeNative(address(receiver), 1 ether, "");
    }

    function testRotateInstallsNewKeyAndBumpsPolicy() public {
        _signedBy(keccak256(KEY0));
        vm.prank(address(account));
        account.rotateNative(KEY1);
        (bytes32 commitment, uint8 algorithm, uint32 policyVersion,) = _control();
        assertEq(commitment, keccak256(KEY1));
        assertEq(uint256(algorithm), 2);
        assertEq(uint256(policyVersion), 1);
        assertEq(uint256(account.keyStartNonce()), 7);

        // The rotated-out key can no longer act as the control key.
        _signedBy(keccak256(KEY0));
        vm.prank(address(account));
        vm.expectRevert(MinervaHashLadderAccount.OnlyControlKey.selector);
        account.rotateNative(KEY0);
    }

    function testRotateOnlyByControlKeyOnNativePath() public {
        _signedBy(keccak256(KEY0));
        vm.expectRevert(MinervaHashLadderAccount.OnlyNativePath.selector);
        account.rotateNative(KEY1);

        _signedBy(keccak256(DEVICE_KEY));
        vm.prank(address(account));
        vm.expectRevert(MinervaHashLadderAccount.OnlyControlKey.selector);
        account.rotateNative(KEY1);
    }

    function testRotateRejectsWrongLength() public {
        _signedBy(keccak256(KEY0));
        vm.prank(address(account));
        vm.expectRevert(abi.encodeWithSelector(MinervaHashLadderAccount.InvalidKeyLength.selector, uint256(3)));
        account.rotateNative(hex"010203");
    }

    function testDeviceKeyScopedAndRevocable() public {
        address[] memory targets = new address[](1);
        targets[0] = address(receiver);
        _signedBy(keccak256(KEY0));
        vm.prank(address(account));
        account.enrollDeviceKeyNative(DEVICE_KEY, targets, 2 ether, 0, 0);

        _signedBy(keccak256(DEVICE_KEY));
        vm.prank(address(account));
        account.executeNative(address(receiver), 1 ether, "");
        assertEq(address(receiver).balance, 1 ether);

        // A device key cannot rotate or reach protected targets.
        vm.prank(address(account));
        vm.expectRevert(MinervaHashLadderAccount.OnlyControlKey.selector);
        account.rotateNative(KEY1);
        vm.prank(address(account));
        vm.expectRevert(abi.encodeWithSelector(MinervaHashLadderAccount.ProtectedTarget.selector, ACCOUNT_CONTROL_REGISTRY));
        account.executeNative(ACCOUNT_CONTROL_REGISTRY, 0, "");

        _signedBy(keccak256(KEY0));
        vm.prank(address(account));
        account.revokeDeviceKeyNative(keccak256(DEVICE_KEY));
        _signedBy(keccak256(DEVICE_KEY));
        vm.prank(address(account));
        vm.expectRevert(abi.encodeWithSelector(MinervaHashLadderAccount.DeviceKeyInactive.selector, keccak256(DEVICE_KEY)));
        account.executeNative(address(receiver), 1 ether, "");
    }

    function testNoOffchainSignatures() public {
        vm.expectRevert(MinervaHashLadderAccount.Unsupported.selector);
        account.isValidSignature(bytes32(0), "");
    }

    /// Consensus relies on this: an account that cannot SELFDESTRUCT or DELEGATECALL can
    /// never be destroyed and recreated with a reset nonce, so no one-time leaf repeats.
    function testRuntimeHasNoSelfdestructOrDelegatecall() public {
        bytes memory code = address(account).code;
        assertTrue(code.length > 0);
        uint256 i = 0;
        while (i < code.length) {
            uint8 op = uint8(code[i]);
            assertTrue(op != 0xff); // SELFDESTRUCT
            assertTrue(op != 0xf4); // DELEGATECALL
            if (op >= 0x60 && op <= 0x7f) i += op - 0x5f; // skip PUSH1..PUSH32 data
            i += 1;
        }
    }
}

contract HashLadderGeneratedCodeTest is Test {
    /// The runtime the fork installs at 0x…0206 must equal a real deployment with the
    /// genesis registries, so getAddress and the node's derivation agree.
    function testGeneratedFactoryRuntimeMatchesDeployment() public {
        MinervaHashLadderAccountFactory f = new MinervaHashLadderAccountFactory(
            0x0000000000000000000000000000000000000201, 0x0000000000000000000000000000000000000202
        );
        assertEq(keccak256(address(f).code), keccak256(HashLadderFactoryRuntime.CODE));
    }
}
