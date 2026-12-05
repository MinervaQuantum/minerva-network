// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {MinervaHashLadderAccount} from "./MinervaHashLadderAccount.sol";

/// @title Factory for hash-ladder accounts (algorithm 2)
/// @notice Installed at 0x…0206 by the minervaHashLadder fork. The node derives the
/// counterfactual address of an algorithm-2 key from this factory's address and
/// MinervaHashLadderAccount's creation code, exactly as getAddress does, and lets this
/// factory deploy at an address that already sent native transactions (keeping its nonce).
contract MinervaHashLadderAccountFactory {
    address public immutable securityModeRegistry;
    address public immutable accountReadinessRegistry;

    event AccountCreated(address indexed account, bytes32 indexed pqPublicKeyCommitment, bytes32 salt);

    constructor(address initialSecurityModeRegistry, address initialAccountReadinessRegistry) {
        securityModeRegistry = initialSecurityModeRegistry;
        accountReadinessRegistry = initialAccountReadinessRegistry;
    }

    function createAccount(bytes32 salt, bytes calldata publicKey) external returns (address account) {
        account = getAddress(salt, publicKey);
        if (account.code.length != 0) return account;

        MinervaHashLadderAccount deployed =
            new MinervaHashLadderAccount{salt: salt}(publicKey, securityModeRegistry, accountReadinessRegistry);
        account = address(deployed);

        emit AccountCreated(account, keccak256(publicKey), salt);
    }

    function getAddress(bytes32 salt, bytes calldata publicKey) public view returns (address) {
        bytes memory bytecode = abi.encodePacked(
            type(MinervaHashLadderAccount).creationCode,
            abi.encode(publicKey, securityModeRegistry, accountReadinessRegistry)
        );
        bytes32 digest = keccak256(abi.encodePacked(bytes1(0xff), address(this), salt, keccak256(bytecode)));
        return address(uint160(uint256(digest)));
    }
}
