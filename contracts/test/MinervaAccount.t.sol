// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "./Test.sol";
import {AccountControlRegistry} from "../src/AccountControlRegistry.sol";
import {AccountReadinessRegistry} from "../src/AccountReadinessRegistry.sol";
import {MinervaAdminVault} from "../src/MinervaAdminVault.sol";
import {MinervaAccount} from "../src/MinervaAccount.sol";
import {MinervaAccountFactory} from "../src/MinervaAccountFactory.sol";
import {MinervaTypes} from "../src/lib/MinervaTypes.sol";
import {SecurityModeRegistry} from "../src/SecurityModeRegistry.sol";

contract MockMLDSA65Verifier {
    fallback(bytes calldata input) external returns (bytes memory) {
        (
            bytes memory publicKey,
            bytes memory message,
            bytes memory context,
            bytes memory signature
        ) = abi.decode(input, (bytes, bytes, bytes, bytes));

        return abi.encode(
            keccak256(signature) == keccak256(abi.encodePacked(keccak256(abi.encode(publicKey, message, context))))
        );
    }
}

/// Stand-in for MINERVA_TX_CONTEXT (0x...4D01): tests choose which key "signed" the
/// native envelope. The etched copy keeps its own storage at the precompile address.
contract MockTxContext {
    address public txAccount;
    bytes32 public signer;
    uint32 public policyVersion;

    function set(address account_, bytes32 signer_, uint32 policyVersion_) external {
        txAccount = account_;
        signer = signer_;
        policyVersion = policyVersion_;
    }

    fallback(bytes calldata) external returns (bytes memory) {
        return abi.encode(txAccount, signer, uint8(1), policyVersion, bytes32(0));
    }
}

contract Receiver {
    event Received(address sender, uint256 value, bytes data);

    receive() external payable {
        emit Received(msg.sender, msg.value, "");
    }

    function ping() external payable returns (bytes4) {
        emit Received(msg.sender, msg.value, msg.data);
        return this.ping.selector;
    }
}

contract MinervaAccountTest is Test {
    address internal constant MLDSA65_PRECOMPILE = 0x0000000000000000000000000000000000004D00;
    address internal constant ACCOUNT_CONTROL_REGISTRY = 0x0000000000000000000000000000000000000204;
    address internal constant MINERVA_TX_CONTEXT = 0x0000000000000000000000000000000000004D01;
    bytes internal constant PUBLIC_KEY = hex"010203040506070809";
    bytes internal constant NEXT_PUBLIC_KEY = hex"aabbccddeeff";
    bytes internal constant DEVICE_KEY = hex"0d0e0f";

    SecurityModeRegistry internal securityModeRegistry;
    AccountReadinessRegistry internal readinessRegistry;
    MinervaAccountFactory internal factory;
    MinervaAccount internal account;
    MinervaAdminVault internal adminVault;
    Receiver internal receiver;

    function setUp() public {
        MockMLDSA65Verifier verifier = new MockMLDSA65Verifier();
        vm.etch(MLDSA65_PRECOMPILE, address(verifier).code);
        vm.etch(ACCOUNT_CONTROL_REGISTRY, address(new AccountControlRegistry()).code);
        vm.etch(MINERVA_TX_CONTEXT, address(new MockTxContext()).code);

        securityModeRegistry = new SecurityModeRegistry();
        readinessRegistry = new AccountReadinessRegistry();
        factory = new MinervaAccountFactory(address(securityModeRegistry), address(readinessRegistry));
        receiver = new Receiver();

        address predicted = factory.getAddress(bytes32("salt"), PUBLIC_KEY);
        address deployed = factory.createAccount(bytes32("salt"), PUBLIC_KEY);
        assertEq(deployed, predicted);

        account = MinervaAccount(payable(deployed));
        adminVault = new MinervaAdminVault(deployed);
        vm.deal(address(account), 10 ether);
        vm.deal(address(adminVault), 5 ether);
    }

    function testPQNativeMetadata() public {
        assertEq(uint256(account.securityMode()), uint256(MinervaTypes.SecurityMode.PQNative));
        assertEq(uint256(securityModeRegistry.accountMode(address(account))), uint256(MinervaTypes.SecurityMode.PQNative));

        (
            bool isMinervaAccount,
            MinervaTypes.SecurityMode mode,
            bytes32 pqPublicKeyCommitment,
            ,

        ) = readinessRegistry.accountReadiness(address(account));

        assertTrue(isMinervaAccount);
        assertEq(uint256(mode), uint256(MinervaTypes.SecurityMode.PQNative));
        assertEq(pqPublicKeyCommitment, keccak256(PUBLIC_KEY));
    }

    function testExecutePQTransfersValue() public {
        bytes memory data = abi.encodeCall(Receiver.ping, ());
        bytes memory message = account.executeMessage(0, address(receiver), 1 ether, data);
        bytes memory signature = signLikeMock(PUBLIC_KEY, message);

        bytes memory result = account.executePQ(address(receiver), 1 ether, data, 0, signature);
        bytes4 selector = abi.decode(result, (bytes4));

        assertTrue(selector == Receiver.ping.selector);
        assertEq(address(receiver).balance, 1 ether);
        assertEq(account.nonce(), 1);
    }

    function testReplayRejected() public {
        bytes memory data = "";
        bytes memory message = account.executeMessage(0, address(receiver), 1 ether, data);
        bytes memory signature = signLikeMock(PUBLIC_KEY, message);

        account.executePQ(address(receiver), 1 ether, data, 0, signature);

        vm.expectRevert(MinervaAccount.InvalidNonce.selector);
        account.executePQ(address(receiver), 1 ether, data, 0, signature);
    }

    function testInvalidPQSignatureRejected() public {
        bytes memory data = "";
        bytes memory badSignature = hex"deadbeef";

        vm.expectRevert(MinervaAccount.InvalidPQSignature.selector);
        account.executePQ(address(receiver), 1 ether, data, 0, badSignature);
    }

    function testRotatePQKeyRequiresCurrentPQAuthorization() public {
        bytes memory message = account.rotateMessage(0, NEXT_PUBLIC_KEY);
        bytes memory signature = signLikeMock(PUBLIC_KEY, message);

        account.rotatePQKey(NEXT_PUBLIC_KEY, 0, signature);

        assertEq(account.pqPublicKeyCommitment(), keccak256(NEXT_PUBLIC_KEY));
        assertEq(account.nonce(), 1);
        assertEq(uint256(account.policyVersion()), 1);

        AccountControlRegistry.Control memory control =
            AccountControlRegistry(ACCOUNT_CONTROL_REGISTRY).controlOf(address(account));
        assertTrue(control.exists);
        assertEq(control.commitment, keccak256(NEXT_PUBLIC_KEY));
        assertEq(uint256(control.algorithm), 1);
        assertEq(uint256(control.policyVersion), 1);
    }

    function testConstructionRecordsControlAtPolicyVersionZero() public {
        AccountControlRegistry.Control memory control =
            AccountControlRegistry(ACCOUNT_CONTROL_REGISTRY).controlOf(address(account));
        assertTrue(control.exists);
        assertEq(control.commitment, keccak256(PUBLIC_KEY));
        assertEq(uint256(control.algorithm), 1);
        assertEq(uint256(control.policyVersion), 0);
        assertEq(uint256(account.policyVersion()), 0);
    }

    function testLegacyOwnerFunctionDoesNotExist() public {
        (bool ok,) = address(account).call(abi.encodeWithSignature("rotateControlKey(address)", address(0xBEEF)));
        assertFalse(ok);
        assertEq(account.pqPublicKeyCommitment(), keccak256(PUBLIC_KEY));
    }

    function testPQAccountControlsAdminVaultTreasury() public {
        address payable recipient = payable(address(0xBEEF));
        bytes memory data = abi.encodeCall(MinervaAdminVault.transferTreasury, (recipient, 2 ether));
        bytes memory message = account.executeMessage(0, address(adminVault), 0, data);
        bytes memory signature = signLikeMock(PUBLIC_KEY, message);

        account.executePQ(address(adminVault), 0, data, 0, signature);

        assertEq(recipient.balance, 2 ether);
        assertEq(address(adminVault).balance, 3 ether);
        assertEq(account.nonce(), 1);
    }

    function testPQAccountControlsAdminVaultPolicy() public {
        bytes32 key = keccak256("faucet.maxDailyMrv");
        bytes32 value = bytes32(uint256(100 ether));
        bytes memory data = abi.encodeCall(MinervaAdminVault.recordPolicy, (key, value));
        bytes memory message = account.executeMessage(0, address(adminVault), 0, data);
        bytes memory signature = signLikeMock(PUBLIC_KEY, message);

        account.executePQ(address(adminVault), 0, data, 0, signature);

        assertEq(adminVault.policyValue(key), value);
        assertEq(adminVault.policyNonce(), 1);
        assertEq(account.nonce(), 1);
    }

    function testLegacyEOACannotControlAdminVault() public {
        vm.expectRevert(MinervaAdminVault.UnauthorizedPQController.selector);
        adminVault.recordPolicy(keccak256("faucet.maxDailyMrv"), bytes32(uint256(100 ether)));
    }

    function signLikeMock(bytes memory publicKey, bytes memory message) internal pure returns (bytes memory) {
        return abi.encodePacked(keccak256(abi.encode(publicKey, message, bytes("MINERVA_ACCOUNT_V1"))));
    }

    // ---- device keys and scoped permissions (native path) ----

    function enrollDevice(address[] memory targets, uint128 valueLimit, uint64 window, uint64 expiry)
        internal
        returns (bytes32 commitment)
    {
        uint256 current = account.nonce();
        bytes memory message = account.enrollMessage(current, DEVICE_KEY, targets, valueLimit, window, expiry);
        account.enrollDeviceKey(DEVICE_KEY, targets, valueLimit, window, expiry, current, signLikeMock(PUBLIC_KEY, message));
        return keccak256(DEVICE_KEY);
    }

    /// Next call runs as a native transaction from the account signed by `signer`.
    function asNative(bytes32 signer) internal {
        MockTxContext(MINERVA_TX_CONTEXT).set(address(account), signer, account.policyVersion());
        vm.prank(address(account));
    }

    function receiverOnly() internal view returns (address[] memory targets) {
        targets = new address[](1);
        targets[0] = address(receiver);
    }

    function testEnrollDeviceKeyRecordsScopeAndRegistry() public {
        bytes32 commitment = enrollDevice(receiverOnly(), 2 ether, 3600, 0);

        assertEq(account.nonce(), 1);
        assertEq(uint256(account.policyVersion()), 1);
        (bool enrolled, bool active, bool anyTarget, uint64 expiry, uint64 window,, uint128 valueLimit, uint128 spent) =
            account.deviceScopes(commitment);
        assertTrue(enrolled);
        assertTrue(active);
        assertFalse(anyTarget);
        assertEq(uint256(expiry), 0);
        assertEq(uint256(window), 3600);
        assertEq(uint256(valueLimit), 2 ether);
        assertEq(uint256(spent), 0);
        assertTrue(account.deviceTargets(commitment, address(receiver)));

        AccountControlRegistry registry = AccountControlRegistry(ACCOUNT_CONTROL_REGISTRY);
        assertEq(uint256(registry.controlOf(address(account)).policyVersion), 1);
        AccountControlRegistry.DeviceKey memory key = registry.deviceKeyOf(address(account), commitment);
        assertTrue(key.exists);
        assertTrue(key.active);
        assertEq(uint256(key.algorithm), 1);
        assertEq(uint256(key.enrolledVersion), 1);

        // The control key keeps working through executePQ at the bumped nonce.
        bytes memory message = account.executeMessage(1, address(receiver), 1 ether, "");
        account.executePQ(address(receiver), 1 ether, "", 1, signLikeMock(PUBLIC_KEY, message));
        assertEq(address(receiver).balance, 1 ether);

        // Re-enrolment and enrolling the control key itself are refused.
        bytes memory again = account.enrollMessage(2, DEVICE_KEY, receiverOnly(), 1, 0, 0);
        bytes memory againSig = signLikeMock(PUBLIC_KEY, again);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.DeviceKeyAlreadyEnrolled.selector, commitment));
        account.enrollDeviceKey(DEVICE_KEY, receiverOnly(), 1, 0, 0, 2, againSig);
        bytes memory self = account.enrollMessage(2, PUBLIC_KEY, receiverOnly(), 1, 0, 0);
        bytes memory selfSig = signLikeMock(PUBLIC_KEY, self);
        vm.expectRevert(MinervaAccount.DeviceKeyIsControlKey.selector);
        account.enrollDeviceKey(PUBLIC_KEY, receiverOnly(), 1, 0, 0, 2, selfSig);
    }

    function testEnrollRequiresControlKeySignature() public {
        bytes memory message = account.enrollMessage(0, DEVICE_KEY, receiverOnly(), 1 ether, 0, 0);
        bytes memory deviceSigned = signLikeMock(DEVICE_KEY, message);
        vm.expectRevert(MinervaAccount.InvalidPQSignature.selector);
        account.enrollDeviceKey(DEVICE_KEY, receiverOnly(), 1 ether, 0, 0, 0, deviceSigned);
    }

    function testDeviceKeyExecutesWithinScope() public {
        bytes32 device = enrollDevice(receiverOnly(), 2 ether, 3600, 0);
        bytes memory data = abi.encodeCall(Receiver.ping, ());

        asNative(device);
        bytes memory result = account.executeNative(address(receiver), 1 ether, data);

        assertTrue(abi.decode(result, (bytes4)) == Receiver.ping.selector);
        assertEq(address(receiver).balance, 1 ether);
        (,,,,,,, uint128 spent) = account.deviceScopes(device);
        assertEq(uint256(spent), 1 ether);
        // No contract nonce is consumed on the native path.
        assertEq(account.nonce(), 1);
    }

    function testDeviceKeyCannotCallOutsideTargetList() public {
        bytes32 device = enrollDevice(receiverOnly(), 2 ether, 3600, 0);
        asNative(device);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.DeviceTargetNotAllowed.selector, address(0xBEEF)));
        account.executeNative(address(0xBEEF), 0, "");
    }

    function testDeviceKeyValueWindow() public {
        bytes32 device = enrollDevice(receiverOnly(), 2 ether, 3600, 0);

        asNative(device);
        account.executeNative(address(receiver), 1 ether, "");
        asNative(device);
        account.executeNative(address(receiver), 1 ether, "");

        asNative(device);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.DeviceValueLimitExceeded.selector, device, uint256(1), uint256(0)));
        account.executeNative(address(receiver), 1, "");

        // A new window resets the spend.
        vm.warp(block.timestamp + 3600);
        asNative(device);
        account.executeNative(address(receiver), 1 ether, "");
        assertEq(address(receiver).balance, 3 ether);

        // The control key is never bound by a device scope.
        asNative(keccak256(PUBLIC_KEY));
        account.executeNative(address(receiver), 5 ether, "");
        assertEq(address(receiver).balance, 8 ether);
    }

    function testDeviceKeyLifetimeCapWhenNoWindow() public {
        bytes32 device = enrollDevice(receiverOnly(), 1 ether, 0, 0);
        asNative(device);
        account.executeNative(address(receiver), 1 ether, "");
        vm.warp(block.timestamp + 365 days);
        asNative(device);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.DeviceValueLimitExceeded.selector, device, uint256(1), uint256(0)));
        account.executeNative(address(receiver), 1, "");
    }

    function testDeviceKeyExpires() public {
        uint64 expiry = uint64(block.timestamp + 100);
        bytes32 device = enrollDevice(receiverOnly(), 1 ether, 0, expiry);
        asNative(device);
        account.executeNative(address(receiver), 1, "");
        vm.warp(expiry);
        asNative(device);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.DeviceKeyExpired.selector, device));
        account.executeNative(address(receiver), 1, "");
    }

    function testDeviceKeyCannotRotateOrReachTheRegistries() public {
        address[] memory any = new address[](0);
        bytes32 device = enrollDevice(any, 1 ether, 0, 0);

        // Through executeNative: the account and the registries are protected targets.
        bytes memory rotate = abi.encodeCall(MinervaAccount.rotatePQKey, (DEVICE_KEY, 1, ""));
        asNative(device);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.ProtectedTarget.selector, address(account)));
        account.executeNative(address(account), 0, rotate);
        asNative(device);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.ProtectedTarget.selector, ACCOUNT_CONTROL_REGISTRY));
        account.executeNative(ACCOUNT_CONTROL_REGISTRY, 0, "");
        asNative(device);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.ProtectedTarget.selector, address(securityModeRegistry)));
        account.executeNative(address(securityModeRegistry), 0, "");

        // Directly: rotation, enrolment and revocation need the control key's signature.
        bytes memory rotateMsg = account.rotateMessage(1, NEXT_PUBLIC_KEY);
        bytes memory deviceSig = signLikeMock(DEVICE_KEY, rotateMsg);
        vm.expectRevert(MinervaAccount.InvalidPQSignature.selector);
        account.rotatePQKey(NEXT_PUBLIC_KEY, 1, deviceSig);
        bytes memory revokeMsg = account.revokeMessage(1, device);
        bytes memory revokeSig = signLikeMock(DEVICE_KEY, revokeMsg);
        vm.expectRevert(MinervaAccount.InvalidPQSignature.selector);
        account.revokeDeviceKey(device, 1, revokeSig);
        assertEq(account.pqPublicKeyCommitment(), keccak256(PUBLIC_KEY));

        // A protected address cannot even be put in a target list.
        address[] memory bad = new address[](1);
        bad[0] = address(account);
        bytes memory enrollMsg = account.enrollMessage(1, NEXT_PUBLIC_KEY, bad, 1, 0, 0);
        bytes memory enrollSig = signLikeMock(PUBLIC_KEY, enrollMsg);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.ProtectedTarget.selector, address(account)));
        account.enrollDeviceKey(NEXT_PUBLIC_KEY, bad, 1, 0, 0, 1, enrollSig);
    }

    function testRevokeDeviceKeyIsFinalAndBumpsPolicy() public {
        bytes32 device = enrollDevice(receiverOnly(), 1 ether, 0, 0);
        bytes memory message = account.revokeMessage(1, device);
        account.revokeDeviceKey(device, 1, signLikeMock(PUBLIC_KEY, message));

        assertEq(uint256(account.policyVersion()), 2);
        assertEq(account.nonce(), 2);
        AccountControlRegistry registry = AccountControlRegistry(ACCOUNT_CONTROL_REGISTRY);
        assertEq(uint256(registry.controlOf(address(account)).policyVersion), 2);
        AccountControlRegistry.DeviceKey memory key = registry.deviceKeyOf(address(account), device);
        assertTrue(key.exists);
        assertFalse(key.active);
        assertEq(uint256(key.enrolledVersion), 2);

        asNative(device);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.DeviceKeyInactive.selector, device));
        account.executeNative(address(receiver), 1, "");

        bytes memory again = account.revokeMessage(2, device);
        bytes memory againSig = signLikeMock(PUBLIC_KEY, again);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.DeviceKeyInactive.selector, device));
        account.revokeDeviceKey(device, 2, againSig);

        bytes memory reenroll = account.enrollMessage(2, DEVICE_KEY, receiverOnly(), 1, 0, 0);
        bytes memory reenrollSig = signLikeMock(PUBLIC_KEY, reenroll);
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.DeviceKeyAlreadyEnrolled.selector, device));
        account.enrollDeviceKey(DEVICE_KEY, receiverOnly(), 1, 0, 0, 2, reenrollSig);
    }

    function testExecuteNativeRequiresTheNativePath() public {
        bytes32 device = enrollDevice(receiverOnly(), 1 ether, 0, 0);

        // Not a self-call: a relayer or another contract cannot use it.
        MockTxContext(MINERVA_TX_CONTEXT).set(address(account), device, 1);
        vm.expectRevert(MinervaAccount.OnlyNativePath.selector);
        account.executeNative(address(receiver), 1, "");

        // Self-call but no native envelope (legacy transaction, eth_call): refused.
        MockTxContext(MINERVA_TX_CONTEXT).set(address(0), bytes32(0), 0);
        vm.prank(address(account));
        vm.expectRevert(MinervaAccount.OnlyNativePath.selector);
        account.executeNative(address(receiver), 1, "");

        // Self-call under another account's envelope: refused.
        MockTxContext(MINERVA_TX_CONTEXT).set(address(0xBEEF), device, 1);
        vm.prank(address(account));
        vm.expectRevert(MinervaAccount.OnlyNativePath.selector);
        account.executeNative(address(receiver), 1, "");

        // Unknown key (never enrolled) under this account's envelope: inactive.
        MockTxContext(MINERVA_TX_CONTEXT).set(address(account), keccak256("stranger"), 1);
        vm.prank(address(account));
        vm.expectRevert(abi.encodeWithSelector(MinervaAccount.DeviceKeyInactive.selector, keccak256("stranger")));
        account.executeNative(address(receiver), 1, "");
    }
}
