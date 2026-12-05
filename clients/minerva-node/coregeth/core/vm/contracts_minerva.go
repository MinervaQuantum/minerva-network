// Copyright 2026 The Minerva Authors
// This file is part of the Minerva Network CoreGeth fork.
//
// The go-ethereum library is free software: you can redistribute it and/or modify
// it under the terms of the GNU Lesser General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

package vm

import (
	"encoding/binary"
	"errors"
	"math/big"

	"github.com/cloudflare/circl/sign/mldsa/mldsa65"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto/hashladder"
	"github.com/ethereum/go-ethereum/params/types/ctypes"
)

const (
	// MinervaDevnetChainID is the local Minerva devnet chain ID.
	MinervaDevnetChainID = 77137

	// MinervaTestnetChainID is the Minerva public testnet chain ID.
	MinervaTestnetChainID = 77138

	// MinervaMainnetChainID is reserved for the Minerva mainnet.
	MinervaMainnetChainID = 77139

	// MinervaMLDSA65VerifyGas is the initial fixed gas cost for one ML-DSA-65 verification.
	//
	// This is intentionally conservative for the first public-testnet path. Before mainnet,
	// benchmark the verifier on target node hardware and replace this with a documented gas model.
	MinervaMLDSA65VerifyGas uint64 = 250000

	mrvABIWordSize = 32
)

// MinervaMLDSA65PrecompileAddress is the Minerva ML-DSA-65 verifier precompile.
// Minerva reserves 0x...4D00-0x...4DFF for its precompiles; 0x...0100 is left to
// RIP-7212 / EIP-7951 P256VERIFY.
var MinervaMLDSA65PrecompileAddress = common.HexToAddress("0x0000000000000000000000000000000000004D00")

// MinervaTxContextPrecompileAddress is MINERVA_TX_CONTEXT: it returns the
// authorization of the MinervaPQTxV1 being executed, so an account contract
// can tell which key signed the native envelope (control key or device key)
// and apply that key's scope. It activates with the account-control rule.
var MinervaTxContextPrecompileAddress = common.HexToAddress("0x0000000000000000000000000000000000004D01")

// minervaTxContextGas is the fixed cost of MINERVA_TX_CONTEXT (five words copied
// from the transaction context, no computation).
const minervaTxContextGas = 100

// IsMinervaTxContextPrecompileEnabled reports whether MINERVA_TX_CONTEXT is
// active at block bn. It shares the account-control activation because device
// keys (which need it) are part of that rule set.
func IsMinervaTxContextPrecompileEnabled(config ctypes.ChainConfigurator, bn *big.Int) bool {
	if config == nil {
		return false
	}
	return config.IsEnabled(config.GetMinervaAccountControlTransition, bn)
}

// minervaTxContext implements MINERVA_TX_CONTEXT. Input is ignored. Output is
//
//	abi.encode(address account, bytes32 keyCommitment, uint8 algorithm, uint32 policyVersion, bytes32 factorySalt)
//
// and all zero when the transaction being executed is not a MinervaPQTxV1
// (legacy transactions where still allowed, eth_call, tracing).
type minervaTxContext struct {
	auth *types.MinervaPQAuth
}

func (c *minervaTxContext) RequiredGas(input []byte) uint64 {
	return minervaTxContextGas
}

func (c *minervaTxContext) Run(input []byte) ([]byte, error) {
	out := make([]byte, 5*mrvABIWordSize)
	if c.auth == nil {
		return out, nil
	}
	copy(out[12:32], c.auth.Account.Bytes())
	copy(out[32:64], c.auth.PublicKeyCommitment.Bytes())
	out[95] = c.auth.Algorithm
	binary.BigEndian.PutUint32(out[124:128], c.auth.PolicyVersion)
	copy(out[128:160], c.auth.FactorySalt.Bytes())
	return out, nil
}

var (
	errMrvABIShortInput = errors.New("minerva mldsa65: abi input too short")
	errMrvABIOffset     = errors.New("minerva mldsa65: abi offset out of bounds")
	errMrvABILength     = errors.New("minerva mldsa65: abi bytes length out of bounds")
)

// IsMinervaMLDSA65PrecompileEnabled reports whether the ML-DSA-65 verifier
// precompile is active at block bn. Activation is a chain-config fork block,
// not a chain-ID check, so behaviour changes have an activation mechanism.
func IsMinervaMLDSA65PrecompileEnabled(config ctypes.ChainConfigurator, bn *big.Int) bool {
	if config == nil {
		return false
	}
	return config.IsEnabled(config.GetMinervaMLDSA65PrecompileTransition, bn)
}

// mrvMLDSA65Verify implements MRV_ML_DSA_65_VERIFY.
//
// Input is raw ABI data, with no function selector:
//
//	abi.encode(bytes publicKey, bytes message, bytes context, bytes signature)
//
// Output is:
//
//	abi.encode(bool valid)
type mrvMLDSA65Verify struct{}

func (c *mrvMLDSA65Verify) RequiredGas(input []byte) uint64 {
	return MinervaMLDSA65VerifyGas
}

func (c *mrvMLDSA65Verify) Run(input []byte) ([]byte, error) {
	publicKey, message, context, signature, err := decodeMrvMLDSA65Input(input)
	if err != nil {
		return encodeMrvBool(false), nil
	}

	var pk mldsa65.PublicKey
	if err := pk.UnmarshalBinary(publicKey); err != nil {
		return encodeMrvBool(false), nil
	}

	return encodeMrvBool(mldsa65.Verify(&pk, message, context, signature)), nil
}

func decodeMrvMLDSA65Input(input []byte) (publicKey []byte, message []byte, context []byte, signature []byte, err error) {
	if len(input) < mrvABIWordSize*4 {
		return nil, nil, nil, nil, errMrvABIShortInput
	}

	publicKey, err = decodeMrvBytesArg(input, 0)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	message, err = decodeMrvBytesArg(input, mrvABIWordSize)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	context, err = decodeMrvBytesArg(input, mrvABIWordSize*2)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	signature, err = decodeMrvBytesArg(input, mrvABIWordSize*3)
	if err != nil {
		return nil, nil, nil, nil, err
	}

	return publicKey, message, context, signature, nil
}

func decodeMrvBytesArg(input []byte, headOffset int) ([]byte, error) {
	offset, err := readMrvUint256AsInt(input[headOffset : headOffset+mrvABIWordSize])
	if err != nil {
		return nil, err
	}
	if offset < mrvABIWordSize*4 || offset+mrvABIWordSize > len(input) {
		return nil, errMrvABIOffset
	}

	length, err := readMrvUint256AsInt(input[offset : offset+mrvABIWordSize])
	if err != nil {
		return nil, err
	}
	dataStart := offset + mrvABIWordSize
	dataEnd := dataStart + length
	if length < 0 || dataEnd < dataStart || dataEnd > len(input) {
		return nil, errMrvABILength
	}

	out := make([]byte, length)
	copy(out, input[dataStart:dataEnd])
	return out, nil
}

func readMrvUint256AsInt(word []byte) (int, error) {
	if len(word) != mrvABIWordSize {
		return 0, errMrvABIShortInput
	}
	for _, b := range word[:24] {
		if b != 0 {
			return 0, errMrvABILength
		}
	}
	value := binary.BigEndian.Uint64(word[24:])
	if value > uint64(int(^uint(0)>>1)) {
		return 0, errMrvABILength
	}
	return int(value), nil
}

func encodeMrvBool(value bool) []byte {
	out := make([]byte, mrvABIWordSize)
	if value {
		out[mrvABIWordSize-1] = 1
	}
	return out
}

// MinervaHashLadderPrecompileAddress is MHL-1 verify (0x…4D02), active from the
// minervaHashLadder fork. Same ABI as the ML-DSA-65 verifier:
//
//	abi.encode(bytes publicKey, bytes message, bytes context, bytes signature) -> abi.encode(bool)
//
// publicKey is the 64-byte MHL-1 public key, or the 72-byte account key (the
// trailing startNonce is ignored: contracts track leaf use themselves).
var MinervaHashLadderPrecompileAddress = common.HexToAddress("0x0000000000000000000000000000000000004D02")

// MinervaHashLadderVerifyGas is the fixed gas for one MHL-1 verification (about
// 2,050 keccak256 calls, priced well above their EVM cost).
const MinervaHashLadderVerifyGas uint64 = 60000

// IsMinervaHashLadderPrecompileEnabled reports whether MHL-1 verify is active at bn.
func IsMinervaHashLadderPrecompileEnabled(config ctypes.ChainConfigurator, bn *big.Int) bool {
	if config == nil {
		return false
	}
	return config.IsEnabled(config.GetMinervaHashLadderTransition, bn)
}

type mrvHashLadderVerify struct{}

func (c *mrvHashLadderVerify) RequiredGas(input []byte) uint64 {
	return MinervaHashLadderVerifyGas
}

func (c *mrvHashLadderVerify) Run(input []byte) ([]byte, error) {
	publicKey, message, context, signature, err := decodeMrvMLDSA65Input(input)
	if err != nil {
		return encodeMrvBool(false), nil
	}
	switch len(publicKey) {
	case hashladder.PublicKeySize:
	case hashladder.PublicKeySize + 8:
		publicKey = publicKey[:hashladder.PublicKeySize]
	default:
		return encodeMrvBool(false), nil
	}
	return encodeMrvBool(hashladder.Verify(publicKey, message, context, signature)), nil
}
