// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccountControlRegistry} from "./AccountControlRegistry.sol";
import {AccountReadinessRegistry} from "./AccountReadinessRegistry.sol";
import {SecurityModeRegistry} from "./SecurityModeRegistry.sol";
import {MinervaTypes} from "./lib/MinervaTypes.sol";

/// @title Minerva hash-ladder account (algorithm 2, MHL-1)
/// @notice An account whose control key is an MHL-1 hash-ladder key. The contract never
/// verifies a signature: consensus verifies the MHL-1 signature on every native
/// transaction, binds the one-time leaf to the account nonce, and checks the key against
/// the AccountControlRegistry record this contract writes. Every control operation is
/// therefore native-path only: the transaction is sent by this account to itself and
/// MINERVA_TX_CONTEXT names the control key as signer.
///
/// Safety invariant relied on by consensus: this contract contains no SELFDESTRUCT and
/// no DELEGATECALL, so the account can never be destroyed and recreated with a reset
/// nonce (which would let a one-time leaf be used twice). A Foundry test scans the
/// runtime bytecode for both opcodes.
///
/// Key format: 72 bytes, the 64-byte MHL-1 public key (PKseed || root) followed by the
/// key's startNonce (uint64, big-endian). The control commitment is keccak256 of all 72.
contract MinervaHashLadderAccount {
    address public constant ACCOUNT_CONTROL_REGISTRY = 0x0000000000000000000000000000000000000204;
    address public constant MINERVA_TX_CONTEXT = 0x0000000000000000000000000000000000004D01;
    uint8 public constant PQ_ALGORITHM_MLDSA65 = 1;
    uint8 public constant PQ_ALGORITHM_HASH_LADDER_1 = 2;
    uint256 public constant KEY_LENGTH = 72;

    /// @notice Scope of an ML-DSA-65 device key, identical to MinervaAccount's.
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
    bytes32 internal pqPublicKeyHash;
    uint256 public lastKeyRotation;
    uint32 public policyVersion;
    MinervaTypes.SecurityMode public securityMode;
    mapping(bytes32 commitment => DeviceScope scope) public deviceScopes;
    mapping(bytes32 commitment => mapping(address target => bool allowed)) public deviceTargets;

    event PQKeyRotated(bytes32 indexed previousPublicKeyCommitment, bytes32 indexed newPublicKeyCommitment, uint64 startNonce);
    event DeviceKeyEnrolled(
        bytes32 indexed commitment, bool anyTarget, uint128 valueLimit, uint64 window, uint64 expiry, uint32 policyVersion
    );
    event DeviceKeyRevoked(bytes32 indexed commitment, uint32 policyVersion);
    event ExecutedNative(bytes32 indexed signer, address indexed target, uint256 value, bytes data);

    error InvalidKeyLength(uint256 length);
    error InvalidTarget();
    error ExecutionFailed(bytes result);
    error OnlyNativePath();
    error OnlyControlKey();
    error Unsupported();
    error DeviceKeyIsControlKey();
    error DeviceKeyAlreadyEnrolled(bytes32 commitment);
    error DeviceKeyInactive(bytes32 commitment);
    error DeviceKeyExpired(bytes32 commitment);
    error DeviceTargetNotAllowed(address target);
    error DeviceValueLimitExceeded(bytes32 commitment, uint256 value, uint256 remaining);
    error ProtectedTarget(address target);

    constructor(bytes memory initialPublicKey, address initialSecurityModeRegistry, address initialAccountReadinessRegistry) {
        if (initialPublicKey.length != KEY_LENGTH) revert InvalidKeyLength(initialPublicKey.length);
        factory = msg.sender;
        pqPublicKey = initialPublicKey;
        pqPublicKeyHash = keccak256(initialPublicKey);
        securityModeRegistry = initialSecurityModeRegistry;
        accountReadinessRegistry = initialAccountReadinessRegistry;
        securityMode = MinervaTypes.SecurityMode.PQNative;
        lastKeyRotation = block.timestamp;

        _recordReadiness();
        _recordControl();
    }

    receive() external payable {}

    /// @dev The transaction is this account's own native transaction, signed by the control key.
    modifier onlyControlNative() {
        if (msg.sender != address(this)) revert OnlyNativePath();
        (address txAccount, bytes32 signer) = _nativeSigner();
        if (txAccount != address(this)) revert OnlyNativePath();
        if (signer != pqPublicKeyHash) revert OnlyControlKey();
        _;
    }

    /// @notice Native-path execution. The control key is unrestricted; an ML-DSA-65 device
    /// key is bound to its scope. Uses CALL only.
    function executeNative(address target, uint256 value, bytes calldata data) external returns (bytes memory result) {
        if (msg.sender != address(this)) revert OnlyNativePath();
        if (target == address(0)) revert InvalidTarget();
        (address txAccount, bytes32 signer) = _nativeSigner();
        if (txAccount != address(this) || signer == bytes32(0)) revert OnlyNativePath();
        if (signer != pqPublicKeyHash) _authorizeDeviceCall(signer, target, value);

        (bool success, bytes memory callResult) = target.call{value: value}(data);
        if (!success) revert ExecutionFailed(callResult);

        emit ExecutedNative(signer, target, value, data);
        return callResult;
    }

    /// @notice Installs a new 72-byte hash-ladder key. Its startNonce should be this
    /// transaction's nonce plus one; consensus enforces leaf = nonce - startNonce.
    function rotateNative(bytes calldata newPublicKey) external onlyControlNative {
        if (newPublicKey.length != KEY_LENGTH) revert InvalidKeyLength(newPublicKey.length);
        bytes32 previous = pqPublicKeyHash;
        pqPublicKey = newPublicKey;
        pqPublicKeyHash = keccak256(newPublicKey);
        lastKeyRotation = block.timestamp;
        policyVersion += 1;
        _recordReadiness();
        _recordControl();
        emit PQKeyRotated(previous, pqPublicKeyHash, uint64(bytes8(newPublicKey[64:72])));
    }

    /// @notice Enrols an ML-DSA-65 device key with a scope (device keys sign dapp traffic;
    /// the hash-ladder key is kept for control and value transfers).
    function enrollDeviceKeyNative(
        bytes calldata devicePublicKey,
        address[] calldata targets,
        uint128 valueLimit,
        uint64 window,
        uint64 expiry
    ) external onlyControlNative {
        bytes32 commitment = keccak256(devicePublicKey);
        if (devicePublicKey.length == 0) revert InvalidKeyLength(0);
        if (commitment == pqPublicKeyHash) revert DeviceKeyIsControlKey();
        if (deviceScopes[commitment].enrolled) revert DeviceKeyAlreadyEnrolled(commitment);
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

    function revokeDeviceKeyNative(bytes32 commitment) external onlyControlNative {
        DeviceScope storage scope = deviceScopes[commitment];
        if (!scope.active) revert DeviceKeyInactive(commitment);
        scope.active = false;
        policyVersion += 1;
        _recordControl();
        AccountControlRegistry(ACCOUNT_CONTROL_REGISTRY).recordDeviceKey(commitment, PQ_ALGORITHM_MLDSA65, false);
        emit DeviceKeyRevoked(commitment, policyVersion);
    }

    /// @notice Off-chain signatures are not offered: they would consume one-time leaves
    /// outside the nonce rule. Use an ML-DSA-65 device key for dapp message signing.
    function isValidSignature(bytes32, bytes calldata) external pure returns (bytes4) {
        revert Unsupported();
    }

    function isProtectedTarget(address target) external view returns (bool) {
        return _isProtectedTarget(target);
    }

    function pqPublicKeyCommitment() public view returns (bytes32) {
        return pqPublicKeyHash;
    }

    /// @notice startNonce of the current key: the leaf for nonce n is n - startNonce.
    function keyStartNonce() external view returns (uint64) {
        bytes memory key = pqPublicKey;
        uint64 start;
        assembly {
            start := shr(192, mload(add(key, 96)))
        }
        return start;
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

    function _recordControl() internal {
        AccountControlRegistry(ACCOUNT_CONTROL_REGISTRY).record(pqPublicKeyHash, PQ_ALGORITHM_HASH_LADDER_1, policyVersion);
    }

    function _recordReadiness() internal {
        if (securityModeRegistry != address(0)) {
            try SecurityModeRegistry(securityModeRegistry).recordMode(address(this), MinervaTypes.SecurityMode.PQNative) {}
            catch {}
        }
        if (accountReadinessRegistry != address(0)) {
            try AccountReadinessRegistry(accountReadinessRegistry).recordPQNative(pqPublicKeyHash, lastKeyRotation) {}
            catch {}
        }
    }
}
