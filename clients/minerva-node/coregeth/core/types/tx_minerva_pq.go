// Copyright 2026 The Minerva Authors
// This file is part of the Minerva CoreGeth fork.
//
// The go-ethereum library is free software: you can redistribute it and/or modify
// it under the terms of the GNU Lesser General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

package types

import (
	"bytes"
	"math/big"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/crypto/hashladder"
	"github.com/ethereum/go-ethereum/rlp"
)

// MinervaPQTxContext is the constant signing-domain prefix and ML-DSA context
// string (FIPS 204 ctx) for MinervaPQTxV1. It is not signer-chosen; a
// transaction cannot carry a different context.
const MinervaPQTxContext = "MINERVA_PQ_TX_V1"

// MinervaPQTxDefaultContext is the pre-Minerva name of MinervaPQTxContext.
const MinervaPQTxDefaultContext = MinervaPQTxContext

// Signature algorithm identifiers carried in MinervaPQTx.PQAlgorithm.
const (
	// MinervaPQAlgorithmMLDSA65 is ML-DSA-65 (FIPS 204).
	MinervaPQAlgorithmMLDSA65 uint8 = 1
	// MinervaPQAlgorithmHashLadder1 is MHL-1 (crypto/hashladder), admitted from the
	// minervaHashLadder fork. See docs/architecture/hash-ladder-accounts.md.
	MinervaPQAlgorithmHashLadder1 uint8 = 2
)

// MHL-1 account key and signature sizes in a MinervaPQTxV1. The key is the 64-byte
// MHL-1 public key followed by the key's startNonce (uint64, big-endian).
const (
	HashLadderKeySize       = hashladder.PublicKeySize + 8
	HashLadderSignatureSize = hashladder.SignatureSize
)

// ML-DSA-65 fixed sizes (FIPS 204).
const (
	MLDSA65PublicKeySize = 1952
	MLDSA65SignatureSize = 3309
)

// MinervaPQTx is the Minerva-native transaction envelope (MinervaPQTxV1).
//
// It carries no secp256k1 signature values. Sender authorization is an ML-DSA
// signature over the signing hash, and the sender is the account address in
// Account. PolicyVersion binds the signature to the account's control-policy
// version so that a rotation or revocation invalidates earlier signatures.

// MinervaPQTx is the pre-Minerva name of MinervaPQTx.
type MinervaPQTx struct {
	ChainID     *big.Int
	Nonce       uint64
	GasTipCap   *big.Int
	GasFeeCap   *big.Int
	Gas         uint64
	Account     common.Address
	FactorySalt common.Hash
	To          *common.Address `rlp:"nil"`
	Value       *big.Int
	Data        []byte
	AccessList  AccessList

	PQAlgorithm   uint8
	PQPublicKey   []byte
	PolicyVersion uint32
	PQSignature   []byte
}

func (tx *MinervaPQTx) copy() TxData {
	cpy := &MinervaPQTx{
		Nonce:         tx.Nonce,
		Gas:           tx.Gas,
		Account:       tx.Account,
		FactorySalt:   tx.FactorySalt,
		To:            copyAddressPtr(tx.To),
		Data:          common.CopyBytes(tx.Data),
		AccessList:    make(AccessList, len(tx.AccessList)),
		PQAlgorithm:   tx.PQAlgorithm,
		PQPublicKey:   common.CopyBytes(tx.PQPublicKey),
		PolicyVersion: tx.PolicyVersion,
		PQSignature:   common.CopyBytes(tx.PQSignature),
		ChainID:       new(big.Int),
		GasTipCap:     new(big.Int),
		GasFeeCap:     new(big.Int),
		Value:         new(big.Int),
	}
	copy(cpy.AccessList, tx.AccessList)
	if tx.ChainID != nil {
		cpy.ChainID.Set(tx.ChainID)
	}
	if tx.GasTipCap != nil {
		cpy.GasTipCap.Set(tx.GasTipCap)
	}
	if tx.GasFeeCap != nil {
		cpy.GasFeeCap.Set(tx.GasFeeCap)
	}
	if tx.Value != nil {
		cpy.Value.Set(tx.Value)
	}
	return cpy
}

func (tx *MinervaPQTx) txType() byte           { return MinervaPQTxType }
func (tx *MinervaPQTx) chainID() *big.Int      { return tx.ChainID }
func (tx *MinervaPQTx) accessList() AccessList { return tx.AccessList }
func (tx *MinervaPQTx) data() []byte           { return tx.Data }
func (tx *MinervaPQTx) gas() uint64            { return tx.Gas }
func (tx *MinervaPQTx) gasFeeCap() *big.Int    { return tx.GasFeeCap }
func (tx *MinervaPQTx) gasTipCap() *big.Int    { return tx.GasTipCap }
func (tx *MinervaPQTx) gasPrice() *big.Int     { return tx.GasFeeCap }
func (tx *MinervaPQTx) value() *big.Int        { return tx.Value }
func (tx *MinervaPQTx) nonce() uint64          { return tx.Nonce }
func (tx *MinervaPQTx) to() *common.Address    { return tx.To }

func (tx *MinervaPQTx) effectiveGasPrice(dst *big.Int, baseFee *big.Int) *big.Int {
	if baseFee == nil {
		return dst.Set(tx.GasFeeCap)
	}
	tip := dst.Sub(tx.GasFeeCap, baseFee)
	if tip.Cmp(tx.GasTipCap) > 0 {
		tip.Set(tx.GasTipCap)
	}
	return tip.Add(tip, baseFee)
}

func (tx *MinervaPQTx) rawSignatureValues() (v, r, s *big.Int) {
	return new(big.Int), new(big.Int), new(big.Int)
}

func (tx *MinervaPQTx) setSignatureValues(chainID, v, r, s *big.Int) {}

func (tx *MinervaPQTx) encode(b *bytes.Buffer) error {
	return rlp.Encode(b, tx)
}

func (tx *MinervaPQTx) decode(input []byte) error {
	return rlp.DecodeBytes(input, tx)
}

// pqContext returns the ML-DSA context string. It is constant for V1.
func (tx *MinervaPQTx) pqContext() []byte {
	return []byte(MinervaPQTxContext)
}

// signingHash is keccak256(0x4D || rlp([context, chainId, nonce, gasTipCap,
// gasFeeCap, gas, account, factorySalt, to, value, data, accessList,
// pqAlgorithm, pqPublicKey, policyVersion])).
func (tx *MinervaPQTx) signingHash() common.Hash {
	return prefixedRlpHash(
		MinervaPQTxType,
		[]interface{}{
			[]byte(MinervaPQTxContext),
			tx.ChainID,
			tx.Nonce,
			tx.GasTipCap,
			tx.GasFeeCap,
			tx.Gas,
			tx.Account,
			tx.FactorySalt,
			tx.To,
			tx.Value,
			tx.Data,
			tx.AccessList,
			tx.PQAlgorithm,
			tx.PQPublicKey,
			tx.PolicyVersion,
		},
	)
}
