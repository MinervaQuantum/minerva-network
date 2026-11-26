// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title AccountControlRegistry
/// @notice Node-readable control record for Minerva accounts.
/// @dev The storage layout is consensus-relevant: the Minerva node reads it
/// directly while validating native transactions (core.ReadMinervaAccountControl).
///
///   base     = keccak256(abi.encode(account, uint256(0)))
///   base     : commitment (bytes32)
///   base + 1 : algorithm (uint8, byte 31) | policyVersion (uint32, bytes 27..30) | exists (bool, byte 26)
///
/// Device keys (additional signing keys with a scope enforced by the account)
/// live in a second mapping, read by core.ReadMinervaDeviceKey:
///
///   slot = keccak256(abi.encode(commitment, keccak256(abi.encode(account, uint256(1)))))
///   slot : algorithm (uint8, byte 31) | enrolledVersion (uint32, bytes 27..30)
///          | active (bool, byte 26) | exists (bool, byte 25)
///
/// Only an account can write its own records (msg.sender == account), and the
/// policy version can only increase, so a stale record can never be restored.
contract AccountControlRegistry {
    struct Control {
        bytes32 commitment;
        uint8 algorithm;
        uint32 policyVersion;
        bool exists;
    }

    struct DeviceKey {
        uint8 algorithm;
        uint32 enrolledVersion;
        bool active;
        bool exists;
    }

    /// @dev Must stay the first state variable: the node assumes mapping slot 0.
    mapping(address account => Control control) private controls;
    /// @dev Must stay the second state variable: the node assumes mapping slot 1.
    mapping(address account => mapping(bytes32 commitment => DeviceKey key)) private deviceKeys;

    event ControlRecorded(address indexed account, bytes32 indexed commitment, uint8 algorithm, uint32 policyVersion);
    event DeviceKeyRecorded(
        address indexed account, bytes32 indexed commitment, uint8 algorithm, bool active, uint32 policyVersion
    );

    error InvalidCommitment();
    error InvalidAlgorithm();
    error PolicyVersionNotIncreasing(uint32 current, uint32 proposed);
    error DeviceKeyIsControlKey();

    function record(bytes32 commitment, uint8 algorithm, uint32 policyVersion) external {
        if (commitment == bytes32(0)) revert InvalidCommitment();
        if (algorithm == 0) revert InvalidAlgorithm();

        Control storage current = controls[msg.sender];
        if (current.exists && policyVersion <= current.policyVersion) {
            revert PolicyVersionNotIncreasing(current.policyVersion, policyVersion);
        }

        controls[msg.sender] = Control({
            commitment: commitment,
            algorithm: algorithm,
            policyVersion: policyVersion,
            exists: true
        });

        emit ControlRecorded(msg.sender, commitment, algorithm, policyVersion);
    }

    function controlOf(address account) external view returns (Control memory) {
        return controls[account];
    }

    /// @notice Records (enrols or revokes) a device key of the calling account.
    /// @dev The account bumps its policy version with `record` in the same
    /// transaction, so transactions pending under the old version lapse. The node
    /// accepts a device key only while `active` is true and only for zero-value
    /// calls to the account itself.
    function recordDeviceKey(bytes32 commitment, uint8 algorithm, bool active) external {
        if (commitment == bytes32(0)) revert InvalidCommitment();
        if (algorithm == 0) revert InvalidAlgorithm();
        Control storage control = controls[msg.sender];
        if (control.commitment == commitment) revert DeviceKeyIsControlKey();

        deviceKeys[msg.sender][commitment] = DeviceKey({
            algorithm: algorithm,
            enrolledVersion: control.policyVersion,
            active: active,
            exists: true
        });

        emit DeviceKeyRecorded(msg.sender, commitment, algorithm, active, control.policyVersion);
    }

    function deviceKeyOf(address account, bytes32 commitment) external view returns (DeviceKey memory) {
        return deviceKeys[account][commitment];
    }
}
