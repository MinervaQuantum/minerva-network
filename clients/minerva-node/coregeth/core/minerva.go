// Copyright 2026 The Minerva Authors
// This file is part of the Minerva CoreGeth fork.
//
// The go-ethereum library is free software: you can redistribute it and/or modify
// it under the terms of the GNU Lesser General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

package core

import (
	"encoding/binary"
	"errors"
	"fmt"
	"math/big"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params/types/ctypes"
	"github.com/holiman/uint256"
)

// ErrMinervaTxTypeNotAllowed is returned when a block or transaction uses a
// non-Minerva transaction type after the Minerva native-only activation.
var ErrMinervaTxTypeNotAllowed = errors.New("minerva: transaction type not allowed after native-only activation")

// IsMinervaNativeOnly reports whether only MinervaPQTxType transactions are
// valid in the block with number bn.
func IsMinervaNativeOnly(config ctypes.ChainConfigurator, bn *big.Int) bool {
	if config == nil {
		return false
	}
	return config.IsEnabled(config.GetMinervaNativeOnlyTransition, bn)
}

// ValidateMinervaTxType rejects every transaction type other than
// MinervaPQTxType once the native-only rule is active at block bn.
//
// This is a consensus rule. It is applied to every transaction of every
// processed block, independent of txpool or RPC policy, so a miner cannot
// include an ECDSA-signed transaction that other nodes would accept.
func ValidateMinervaTxType(config ctypes.ChainConfigurator, bn *big.Int, tx *types.Transaction) error {
	if tx.Type() == types.MinervaPQTxType || !IsMinervaNativeOnly(config, bn) {
		return nil
	}
	return fmt.Errorf("%w (%w): type %d, tx %s", ErrMinervaTxTypeNotAllowed, ErrTxTypeNotSupported, tx.Type(), tx.Hash().Hex())
}

// ValidateMinervaTxTypes applies ValidateMinervaTxType to a block body.
func ValidateMinervaTxTypes(config ctypes.ChainConfigurator, bn *big.Int, txs types.Transactions) error {
	if !IsMinervaNativeOnly(config, bn) {
		return nil
	}
	for i, tx := range txs {
		if err := ValidateMinervaTxType(config, bn, tx); err != nil {
			return fmt.Errorf("block tx %d: %w", i, err)
		}
	}
	return nil
}

// MinervaBaseFeeMinerShareBps is the share of the EIP-1559 base fee paid to the
// block producer under the Minerva monetary rules (whitepaper: 70 % of the base
// fee burned, 30 % to the miner). The rest is burned exactly as under EIP-1559.
const MinervaBaseFeeMinerShareBps = 3000

// IsMinervaEmissionEnabled reports whether the Minerva monetary rules (block
// reward schedule, winner-only rewards, base-fee split) apply at block bn.
func IsMinervaEmissionEnabled(config ctypes.ChainConfigurator, bn *big.Int) bool {
	if config == nil {
		return false
	}
	return config.IsEnabled(config.GetMinervaEmissionTransition, bn)
}

// MinervaBaseFeeMinerShare is the part of baseFee*gasUsed the block producer
// receives: floor(baseFee * gasUsed * 3000 / 10000).
func MinervaBaseFeeMinerShare(baseFee *big.Int, gasUsed uint64) *uint256.Int {
	if baseFee == nil || baseFee.Sign() <= 0 || gasUsed == 0 {
		return uint256.NewInt(0)
	}
	share := new(big.Int).Mul(baseFee, new(big.Int).SetUint64(gasUsed))
	share.Mul(share, big.NewInt(MinervaBaseFeeMinerShareBps))
	share.Div(share, big.NewInt(10_000))
	out, _ := uint256.FromBig(share)
	return out
}

// MinervaAccountControl is the control record of a deployed Minerva account as
// stored by the AccountControlRegistry system contract.
type MinervaAccountControl struct {
	Commitment    common.Hash // keccak256(current public key)
	Algorithm     uint8       // types.MinervaPQAlgorithm*
	PolicyVersion uint32
	Exists        bool
}

var (
	ErrMinervaControlRecordMissing = errors.New("minerva: deployed account has no control record")
	ErrMinervaStaleControlKey      = errors.New("minerva: transaction key is not the account's current control key")
	ErrMinervaControlAlgorithm     = errors.New("minerva: transaction algorithm does not match the account's control record")
	ErrMinervaPolicyVersion        = errors.New("minerva: transaction policy version does not match the account's control record")
)

// IsMinervaHashLadderEnabled reports whether MHL-1 hash-ladder keys (algorithm 2)
// are admitted at block bn.
func IsMinervaHashLadderEnabled(config ctypes.ChainConfigurator, bn *big.Int) bool {
	if config == nil {
		return false
	}
	return config.IsEnabled(config.GetMinervaHashLadderTransition, bn)
}

// ApplyMinervaHashLadderFork installs the hash-ladder account factory at
// 0x…0206. It runs once, at the minervaHashLadder fork block, before the block's
// transactions, in block processing, block production and chain generation alike.
func ApplyMinervaHashLadderFork(config ctypes.ChainConfigurator, number uint64, statedb vm.StateDB) {
	if config == nil {
		return
	}
	at := config.GetMinervaHashLadderTransition()
	if at == nil || *at != number {
		return
	}
	factory := types.MinervaSystemHashLadderAccountFactory
	if !statedb.Exist(factory) {
		statedb.CreateAccount(factory)
	}
	statedb.SetCode(factory, types.MinervaHashLadderAccountFactoryRuntime)
	if statedb.GetNonce(factory) == 0 {
		// EIP-161: a contract account starts at nonce 1.
		statedb.SetNonce(factory, 1)
	}
}

// IsMinervaAccountControlEnabled reports whether deployed accounts' control
// records are a consensus check for native transactions at block bn.
func IsMinervaAccountControlEnabled(config ctypes.ChainConfigurator, bn *big.Int) bool {
	if config == nil {
		return false
	}
	return config.IsEnabled(config.GetMinervaAccountControlTransition, bn)
}

// MinervaAccountControlSlot is the base storage slot of an account's control
// record in the registry: keccak256(abi.encode(account, uint256(0))), i.e. the
// Solidity mapping slot for `mapping(address => Control)` declared first.
func MinervaAccountControlSlot(account common.Address) common.Hash {
	var buf [64]byte
	copy(buf[12:32], account.Bytes())
	return crypto.Keccak256Hash(buf[:])
}

// ReadMinervaAccountControl reads the registry record of account.
//
// Solidity layout of `struct Control { bytes32 commitment; uint8 algorithm;
// uint32 policyVersion; bool exists; }`:
//
//	slot base     : commitment
//	slot base + 1 : byte 31 = algorithm, bytes 27..30 = policyVersion (big-endian), byte 26 = exists
func ReadMinervaAccountControl(statedb vm.StateDB, account common.Address) MinervaAccountControl {
	base := MinervaAccountControlSlot(account)
	next := common.BigToHash(new(big.Int).Add(base.Big(), common.Big1))
	commitment := statedb.GetState(types.MinervaSystemAccountControlRegistry, base)
	packed := statedb.GetState(types.MinervaSystemAccountControlRegistry, next)
	return MinervaAccountControl{
		Commitment:    commitment,
		Algorithm:     packed[31],
		PolicyVersion: binary.BigEndian.Uint32(packed[27:31]),
		Exists:        packed[26] != 0,
	}
}

// PackMinervaAccountControl returns the two storage words the registry stores
// for a record. It is the inverse of ReadMinervaAccountControl and exists so
// tests and genesis tooling share one layout definition.
func PackMinervaAccountControl(rec MinervaAccountControl) (commitment common.Hash, packed common.Hash) {
	packed[31] = rec.Algorithm
	binary.BigEndian.PutUint32(packed[27:31], rec.PolicyVersion)
	if rec.Exists {
		packed[26] = 1
	}
	return rec.Commitment, packed
}

// MinervaDeviceKey is the registry record of an additional ("device") key of a
// deployed account. A device key signs native transactions with its own public
// key at the account's current policy version. The node decides only whether
// the key may sign at all; what it may do (targets, value window, expiry) is
// the account contract's decision, which is why a device-key transaction must
// be a zero-value call to the account itself (see ValidateMinervaAccountControl).
type MinervaDeviceKey struct {
	Algorithm       uint8  // types.MinervaPQAlgorithm*
	EnrolledVersion uint32 // account policy version written with the record
	Active          bool
	Exists          bool
}

var (
	ErrMinervaDeviceKeyRevoked = errors.New("minerva: transaction key is a revoked device key of the account")
	ErrMinervaDeviceKeyScope   = errors.New("minerva: device key transactions must be zero-value calls to the account itself")
)

// MinervaDeviceKeySlot is the storage slot of a device-key record:
// keccak256(abi.encode(commitment, keccak256(abi.encode(account, uint256(1))))),
// the Solidity slot of `mapping(address => mapping(bytes32 => DeviceKey))`
// declared second in the registry.
func MinervaDeviceKeySlot(account common.Address, commitment common.Hash) common.Hash {
	var outer [64]byte
	copy(outer[12:32], account.Bytes())
	outer[63] = 1
	outerHash := crypto.Keccak256Hash(outer[:])
	var inner [64]byte
	copy(inner[0:32], commitment.Bytes())
	copy(inner[32:64], outerHash.Bytes())
	return crypto.Keccak256Hash(inner[:])
}

// ReadMinervaDeviceKey reads the device-key record (account, commitment).
//
// Solidity layout of `struct DeviceKey { uint8 algorithm; uint32 enrolledVersion;
// bool active; bool exists; }`, packed in one word:
//
//	byte 31 = algorithm, bytes 27..30 = enrolledVersion (big-endian), byte 26 = active, byte 25 = exists
func ReadMinervaDeviceKey(statedb vm.StateDB, account common.Address, commitment common.Hash) MinervaDeviceKey {
	packed := statedb.GetState(types.MinervaSystemAccountControlRegistry, MinervaDeviceKeySlot(account, commitment))
	return MinervaDeviceKey{
		Algorithm:       packed[31],
		EnrolledVersion: binary.BigEndian.Uint32(packed[27:31]),
		Active:          packed[26] != 0,
		Exists:          packed[25] != 0,
	}
}

// PackMinervaDeviceKey is the inverse of ReadMinervaDeviceKey.
func PackMinervaDeviceKey(rec MinervaDeviceKey) (packed common.Hash) {
	packed[31] = rec.Algorithm
	binary.BigEndian.PutUint32(packed[27:31], rec.EnrolledVersion)
	if rec.Active {
		packed[26] = 1
	}
	if rec.Exists {
		packed[25] = 1
	}
	return packed
}

// ValidateMinervaAccountControl enforces the account-lifecycle authorization
// rule (Compatibility Specification, section 4) for a native transaction whose
// sender derivation already passed (chain ID, CREATE2 binding, signature):
//
//   - a counterfactual account is controlled by its CREATE2 binding and must
//     use policy version 0;
//   - a deployed account is controlled by the registry record: the transaction
//     key, algorithm and policy version must equal the record. A key rotated
//     out on-chain therefore cannot sign native transactions any more;
//   - an active device key of a deployed account may sign at the account's
//     current policy version, but only a zero-value call to the account
//     itself, so every device-key action passes through the account's scope
//     checks (the account learns the signing key from the MINERVA_TX_CONTEXT
//     precompile). A revoked device key is refused.
//
// to and value are the transaction's destination and value.
func ValidateMinervaAccountControl(config ctypes.ChainConfigurator, bn *big.Int, statedb vm.StateDB, auth *types.MinervaPQAuth, to *common.Address, value *big.Int) error {
	if auth == nil {
		return nil
	}
	// Algorithm 2 (MHL-1) exists only from the minervaHashLadder fork. Sender
	// verification accepts its signatures cryptographically; this is the activation
	// gate, applied by the txpool and by block processing alike.
	if auth.Algorithm == types.MinervaPQAlgorithmHashLadder1 && !IsMinervaHashLadderEnabled(config, bn) {
		return fmt.Errorf("%w: algorithm %d requires the minervaHashLadder activation", ErrMinervaControlAlgorithm, auth.Algorithm)
	}
	if !IsMinervaAccountControlEnabled(config, bn) {
		// Without the activation the CREATE2 binding, enforced by sender derivation
		// at policy version 0, is the only control rule; higher versions have no
		// meaning and are rejected.
		if auth.PolicyVersion != 0 {
			return fmt.Errorf("%w: policy version %d requires the Minerva account-control activation", ErrMinervaPolicyVersion, auth.PolicyVersion)
		}
		return nil
	}
	codeHash := statedb.GetCodeHash(auth.Account)
	deployed := codeHash != (common.Hash{}) && codeHash != types.EmptyCodeHash
	if !deployed {
		if auth.PolicyVersion != 0 {
			return fmt.Errorf("%w: counterfactual account %s requires policy version 0, got %d", ErrMinervaPolicyVersion, auth.Account, auth.PolicyVersion)
		}
		return nil
	}
	rec := ReadMinervaAccountControl(statedb, auth.Account)
	if !rec.Exists {
		return fmt.Errorf("%w: account %s", ErrMinervaControlRecordMissing, auth.Account)
	}
	if rec.Commitment == auth.PublicKeyCommitment {
		if rec.Algorithm != auth.Algorithm {
			return fmt.Errorf("%w: account %s, record %d, tx %d", ErrMinervaControlAlgorithm, auth.Account, rec.Algorithm, auth.Algorithm)
		}
		if rec.PolicyVersion != auth.PolicyVersion {
			return fmt.Errorf("%w: account %s, record %d, tx %d", ErrMinervaPolicyVersion, auth.Account, rec.PolicyVersion, auth.PolicyVersion)
		}
		return nil
	}
	// Not the control key: it may be an enrolled device key.
	dev := ReadMinervaDeviceKey(statedb, auth.Account, auth.PublicKeyCommitment)
	if !dev.Exists {
		return fmt.Errorf("%w: account %s", ErrMinervaStaleControlKey, auth.Account)
	}
	if !dev.Active {
		return fmt.Errorf("%w: account %s", ErrMinervaDeviceKeyRevoked, auth.Account)
	}
	if dev.Algorithm != auth.Algorithm {
		return fmt.Errorf("%w: account %s, device record %d, tx %d", ErrMinervaControlAlgorithm, auth.Account, dev.Algorithm, auth.Algorithm)
	}
	if rec.PolicyVersion != auth.PolicyVersion {
		return fmt.Errorf("%w: account %s, record %d, tx %d", ErrMinervaPolicyVersion, auth.Account, rec.PolicyVersion, auth.PolicyVersion)
	}
	if to == nil || *to != auth.Account || (value != nil && value.Sign() != 0) {
		return fmt.Errorf("%w: account %s", ErrMinervaDeviceKeyScope, auth.Account)
	}
	return nil
}
