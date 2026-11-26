// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccountControlRegistry} from "./AccountControlRegistry.sol";
import {AccountReadinessRegistry} from "./AccountReadinessRegistry.sol";
import {SecurityModeRegistry} from "./SecurityModeRegistry.sol";
import {MinervaTypes} from "./lib/MinervaTypes.sol";

contract MinervaAccount {
    bytes4 internal constant EIP1271_MAGIC_VALUE = 0x1626ba7e;
    bytes4 internal constant EIP1271_INVALID_VALUE = 0xffffffff;

    address public constant MLDSA65_PRECOMPILE = 0x0000000000000000000000000000000000004D00;
    address public constant ACCOUNT_CONTROL_REGISTRY = 0x0000000000000000000000000000000000000204;
    uint8 public constant PQ_ALGORITHM_MLDSA65 = 1;
    bytes public constant MLDSA_CONTEXT = "MINERVA_ACCOUNT_V1";
    /// @notice MINERVA_TX_CONTEXT precompile: returns the native envelope's authorization
    /// (account, key commitment, algorithm, policy version, factory salt).
    address public constant MINERVA_TX_CONTEXT = 0x0000000000000000000000000000000000004D01;

    bytes32 internal constant EXECUTE_DOMAIN =
        keccak256("MinervaAccount.executePQ(uint256 chainId,address account,uint256 nonce,address target,uint256 value,bytes32 dataHash)");
    bytes32 internal constant ROTATE_DOMAIN =
        keccak256("MinervaAccount.rotatePQKey(uint256 chainId,address account,uint256 nonce,bytes32 newPublicKeyHash)");
    bytes32 internal constant ENROLL_DOMAIN =
        keccak256("MinervaAccount.enrollDeviceKey(uint256 chainId,address account,uint256 nonce,bytes32 deviceKeyHash,bytes32 scopeHash)");
    bytes32 internal constant REVOKE_DOMAIN =
        keccak256("MinervaAccount.revokeDeviceKey(uint256 chainId,address account,uint256 nonce,bytes32 deviceKeyHash)");

    /// @notice Scope of a device key. `window == 0` makes `valueLimit` a lifetime cap;
    /// `expiry == 0` means no expiry; an empty target list at enrolment means any target
    /// except the protected ones (this account, the registries).
    struct DeviceScope {
        bool enrolled;
        bool active;
        bool anyTarget;
        uint64 expiry;
        uint64 window;
        uint64 windowStart;
        uint128 valueLimit;
        uint128 spent;
    }

    address public immutable factory;
    address public immutable securityModeRegistry;
    address public immutable accountReadinessRegistry;

    bytes public pqPublicKey;
    /// @dev keccak256(pqPublicKey), cached so policy checks on the native path do not
    /// re-read the 1952-byte key from storage (about 130k gas).
    bytes32 internal pqPublicKeyHash;
    uint256 public nonce;
    uint256 public lastKeyRotation;
    /// @notice Control-policy version bound by native transactions; increments on every rotation.
    uint32 public policyVersion;
    MinervaTypes.SecurityMode public securityMode;
    mapping(bytes32 commitment => DeviceScope scope) public deviceScopes;
    mapping(bytes32 commitment => mapping(address target => bool allowed)) public deviceTargets;

    event ExecutedPQ(address indexed target, uint256 value, bytes data, uint256 nonce);
    event PQKeyRotated(bytes32 indexed previousPublicKeyCommitment, bytes32 indexed newPublicKeyCommitment, uint256 nonce);
    event DeviceKeyEnrolled(
        bytes32 indexed commitment, bool anyTarget, uint128 valueLimit, uint64 window, uint64 expiry, uint32 policyVersion
    );
    event DeviceKeyRevoked(bytes32 indexed commitment, uint32 policyVersion);
    event ExecutedNative(bytes32 indexed signer, address indexed target, uint256 value, bytes data);

    error InvalidNonce();
    error InvalidPQSignature();
    error InvalidTarget();
    error ExecutionFailed(bytes result);
    error PublicKeyRequired();
    error OnlyNativePath();
    error DeviceKeyIsControlKey();
    error DeviceKeyAlreadyEnrolled(bytes32 commitment);
    error DeviceKeyInactive(bytes32 commitment);
    error DeviceKeyExpired(bytes32 commitment);
    error DeviceTargetNotAllowed(address target);
    error DeviceValueLimitExceeded(bytes32 commitment, uint256 value, uint256 remaining);
    error ProtectedTarget(address target);

    constructor(
        bytes memory initialPQPublicKey,
        address initialSecurityModeRegistry,
        address initialAccountReadinessRegistry
    ) {
        if (initialPQPublicKey.length == 0) revert PublicKeyRequired();

        factory = msg.sender;
        pqPublicKey = initialPQPublicKey;
        pqPublicKeyHash = keccak256(initialPQPublicKey);
        securityModeRegistry = initialSecurityModeRegistry;
        accountReadinessRegistry = initialAccountReadinessRegistry;
        securityMode = MinervaTypes.SecurityMode.PQNative;
        lastKeyRotation = block.timestamp;

        _recordReadiness();
        _recordControl();
    }

    receive() external payable {}

    function executePQ(
        address target,
        uint256 value,
        bytes calldata data,
        uint256 expectedNonce,
        bytes calldata signature
    ) external returns (bytes memory result) {
        if (target == address(0)) revert InvalidTarget();
        if (expectedNonce != nonce) revert InvalidNonce();

        bytes memory message = executeMessage(expectedNonce, target, value, data);
        if (!_verifyPQ(pqPublicKey, message, signature)) revert InvalidPQSignature();

        nonce++;
        (bool success, bytes memory callResult) = target.call{value: value}(data);
        if (!success) revert ExecutionFailed(callResult);

        emit ExecutedPQ(target, value, data, expectedNonce);
        return callResult;
    }

    function rotatePQKey(
        bytes calldata newPQPublicKey,
        uint256 expectedNonce,
        bytes calldata signature
    ) external {
        if (newPQPublicKey.length == 0) revert PublicKeyRequired();
        if (expectedNonce != nonce) revert InvalidNonce();

        bytes memory message = rotateMessage(expectedNonce, newPQPublicKey);
        if (!_verifyPQ(pqPublicKey, message, signature)) revert InvalidPQSignature();

        bytes32 previousCommitment = pqPublicKeyCommitment();
        pqPublicKey = newPQPublicKey;
        pqPublicKeyHash = keccak256(newPQPublicKey);
        nonce++;
        lastKeyRotation = block.timestamp;
        policyVersion += 1;
        _recordReadiness();
        _recordControl();

        emit PQKeyRotated(previousCommitment, pqPublicKeyCommitment(), expectedNonce);
    }

    /// @notice Enrols a device key with a scope. Authorized by the control key; bumps the
    /// policy version so the node and the registry see the new key set atomically.
    function enrollDeviceKey(
        bytes calldata devicePublicKey,
        address[] calldata targets,
        uint128 valueLimit,
        uint64 window,
        uint64 expiry,
        uint256 expectedNonce,
        bytes calldata signature
    ) external {
        if (devicePublicKey.length == 0) revert PublicKeyRequired();
        if (expectedNonce != nonce) revert InvalidNonce();
        bytes32 commitment = keccak256(devicePublicKey);
        if (commitment == pqPublicKeyCommitment()) revert DeviceKeyIsControlKey();
        if (deviceScopes[commitment].enrolled) revert DeviceKeyAlreadyEnrolled(commitment);

        bytes memory message = enrollMessage(expectedNonce, devicePublicKey, targets, valueLimit, window, expiry);
        if (!_verifyPQ(pqPublicKey, message, signature)) revert InvalidPQSignature();

        nonce++;
        deviceScopes[commitment] = DeviceScope({
            enrolled: true,
            active: true,
            anyTarget: targets.length == 0,
            expiry: expiry,
            window: window,
            windowStart: uint64(block.timestamp),
            valueLimit: valueLimit,
            spent: 0
        });
        for (uint256 i = 0; i < targets.length; i++) {
            if (_isProtectedTarget(targets[i])) revert ProtectedTarget(targets[i]);
            deviceTargets[commitment][targets[i]] = true;
        }
        policyVersion += 1;
        _recordControl();
        AccountControlRegistry(ACCOUNT_CONTROL_REGISTRY).recordDeviceKey(commitment, PQ_ALGORITHM_MLDSA65, true);

        emit DeviceKeyEnrolled(commitment, targets.length == 0, valueLimit, window, expiry, policyVersion);
    }

    /// @notice Revokes a device key for good (a revoked commitment cannot be re-enrolled).
    /// Authorized by the control key; bumps the policy version so pending device
    /// transactions lapse in the txpool as well.
    function revokeDeviceKey(bytes32 commitment, uint256 expectedNonce, bytes calldata signature) external {
        if (expectedNonce != nonce) revert InvalidNonce();
        DeviceScope storage scope = deviceScopes[commitment];
        if (!scope.active) revert DeviceKeyInactive(commitment);

        bytes memory message = revokeMessage(expectedNonce, commitment);
        if (!_verifyPQ(pqPublicKey, message, signature)) revert InvalidPQSignature();

        nonce++;
        scope.active = false;
        policyVersion += 1;
        _recordControl();
        AccountControlRegistry(ACCOUNT_CONTROL_REGISTRY).recordDeviceKey(commitment, PQ_ALGORITHM_MLDSA65, false);

        emit DeviceKeyRevoked(commitment, policyVersion);
    }

    /// @notice Native-path execution. The MinervaPQTxV1 envelope is the authorization:
    /// only the account itself can call this (a native transaction from this account
    /// has msg.sender == address(this)) and the signing key is read from
    /// MINERVA_TX_CONTEXT. The control key is unrestricted; a device key is bound to
    /// its scope. No contract nonce: the EVM account nonce orders native transactions.
    function executeNative(address target, uint256 value, bytes calldata data)
        external
        returns (bytes memory result)
    {
        if (msg.sender != address(this)) revert OnlyNativePath();
        if (target == address(0)) revert InvalidTarget();
        (address txAccount, bytes32 signer) = _nativeSigner();
        if (txAccount != address(this) || signer == bytes32(0)) revert OnlyNativePath();
        if (signer != pqPublicKeyCommitment()) _authorizeDeviceCall(signer, target, value);

        (bool success, bytes memory callResult) = target.call{value: value}(data);
        if (!success) revert ExecutionFailed(callResult);

        emit ExecutedNative(signer, target, value, data);
        return callResult;
    }

    function executeMessage(
        uint256 expectedNonce,
        address target,
        uint256 value,
        bytes calldata data
    ) public view returns (bytes memory) {
        return abi.encodePacked(
            EXECUTE_DOMAIN,
            block.chainid,
            address(this),
            expectedNonce,
            target,
            value,
            keccak256(data)
        );
    }

    function rotateMessage(uint256 expectedNonce, bytes calldata newPQPublicKey) public view returns (bytes memory) {
        return abi.encodePacked(
            ROTATE_DOMAIN,
            block.chainid,
            address(this),
            expectedNonce,
            keccak256(newPQPublicKey)
        );
    }

    function enrollMessage(
        uint256 expectedNonce,
        bytes calldata devicePublicKey,
        address[] calldata targets,
        uint128 valueLimit,
        uint64 window,
        uint64 expiry
    ) public view returns (bytes memory) {
        return abi.encodePacked(
            ENROLL_DOMAIN,
            block.chainid,
            address(this),
            expectedNonce,
            keccak256(devicePublicKey),
            keccak256(abi.encode(targets, valueLimit, window, expiry))
        );
    }

    function revokeMessage(uint256 expectedNonce, bytes32 commitment) public view returns (bytes memory) {
        return abi.encodePacked(REVOKE_DOMAIN, block.chainid, address(this), expectedNonce, commitment);
    }

    /// @notice Targets a device key can never call, whatever its scope: anything that
    /// could change the account's keys or policy.
    function isProtectedTarget(address target) external view returns (bool) {
        return _isProtectedTarget(target);
    }

    function isValidSignature(bytes32 digest, bytes calldata signature) external view returns (bytes4) {
        return _verifyPQ(pqPublicKey, abi.encodePacked(digest), signature)
            ? EIP1271_MAGIC_VALUE
            : EIP1271_INVALID_VALUE;
    }

    function pqPublicKeyCommitment() public view returns (bytes32) {
        return pqPublicKeyHash;
    }

    function _isProtectedTarget(address target) internal view returns (bool) {
        return target == address(this) || target == ACCOUNT_CONTROL_REGISTRY || target == securityModeRegistry
            || target == accountReadinessRegistry;
    }

    function _nativeSigner() internal view returns (address txAccount, bytes32 signer) {
        (bool ok, bytes memory result) = MINERVA_TX_CONTEXT.staticcall("");
        if (!ok || result.length < 160) revert OnlyNativePath();
        (txAccount, signer,,,) = abi.decode(result, (address, bytes32, uint8, uint32, bytes32));
    }

    function _authorizeDeviceCall(bytes32 commitment, address target, uint256 value) internal {
        DeviceScope storage scope = deviceScopes[commitment];
        if (!scope.active) revert DeviceKeyInactive(commitment);
        if (scope.expiry != 0 && block.timestamp >= scope.expiry) revert DeviceKeyExpired(commitment);
        if (_isProtectedTarget(target)) revert ProtectedTarget(target);
        if (!scope.anyTarget && !deviceTargets[commitment][target]) revert DeviceTargetNotAllowed(target);
        if (scope.window != 0 && block.timestamp >= uint256(scope.windowStart) + scope.window) {
            scope.windowStart = uint64(block.timestamp);
            scope.spent = 0;
        }
        uint256 remaining = scope.valueLimit - scope.spent;
        if (value > remaining) revert DeviceValueLimitExceeded(commitment, value, remaining);
        scope.spent += uint128(value);
    }

    function _verifyPQ(
        bytes memory publicKey,
        bytes memory message,
        bytes calldata signature
    ) internal view returns (bool) {
        (bool ok, bytes memory result) = MLDSA65_PRECOMPILE.staticcall(
            abi.encode(publicKey, message, MLDSA_CONTEXT, signature)
        );
        return ok && result.length >= 32 && abi.decode(result, (bool));
    }

    /// @dev Consensus-relevant: the node rejects native transactions from a deployed
    /// account whose registry record does not match the transaction's key and
    /// policy version. The call is deliberately not wrapped in try/catch.
    function _recordControl() internal {
        AccountControlRegistry(ACCOUNT_CONTROL_REGISTRY).record(
            pqPublicKeyCommitment(),
            PQ_ALGORITHM_MLDSA65,
            policyVersion
        );
    }

    function _recordReadiness() internal {
        if (securityModeRegistry != address(0)) {
            try SecurityModeRegistry(securityModeRegistry).recordMode(address(this), MinervaTypes.SecurityMode.PQNative) {}
            catch {}
        }

        if (accountReadinessRegistry != address(0)) {
            try AccountReadinessRegistry(accountReadinessRegistry).recordPQNative(pqPublicKeyCommitment(), lastKeyRotation) {}
            catch {}
        }
    }
}

