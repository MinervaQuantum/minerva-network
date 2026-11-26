// Copyright 2026 The Minerva Authors
// This file is part of the Minerva Network CoreGeth fork.

package txpool

import (
	"errors"
	"math/big"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/params/types/coregeth"
)

func TestMinervaEOATxsDisabledRejectsLegacyPoolTransaction(t *testing.T) {
	t.Setenv("MINERVA_EOA_TXS", "0")
	tx := types.NewTransaction(
		0,
		common.HexToAddress("0x000000000000000000000000000000000000dEaD"),
		big.NewInt(1),
		21_000,
		big.NewInt(1),
		nil,
	)
	err := ValidateTransaction(tx, &types.Header{GasLimit: 30_000_000}, nil, &ValidationOptions{
		Accept:  TxTypes(types.LegacyTxType, types.AccessListTxType, types.DynamicFeeTxType, types.MinervaPQTxType),
		MaxSize: 128 * 1024,
		MinTip:  big.NewInt(0),
	})
	if !errors.Is(err, core.ErrTxTypeNotSupported) {
		t.Fatalf("expected ErrTxTypeNotSupported, got %v", err)
	}
}

func TestMinervaNativeOnlyRuleRejectsLegacyPoolTransactionByChainConfig(t *testing.T) {
	t.Setenv("MINERVA_EOA_TXS", "")
	tx := types.NewTransaction(
		0,
		common.HexToAddress("0x000000000000000000000000000000000000dEaD"),
		big.NewInt(1),
		21_000,
		big.NewInt(1),
		nil,
	)
	config := &coregeth.CoreGethChainConfig{ChainID: big.NewInt(77137), MinervaNativeOnlyFBlock: big.NewInt(5)}
	opts := &ValidationOptions{
		Config:  config,
		Accept:  TxTypes(types.LegacyTxType, types.AccessListTxType, types.DynamicFeeTxType, types.MinervaPQTxType),
		MaxSize: 128 * 1024,
		MinTip:  big.NewInt(0),
	}
	// Head 3: next block is 4, rule not yet active, so the legacy tx passes the type gate
	// (it fails later for an unrelated reason: nil signer).
	signer := types.NewEIP155Signer(big.NewInt(77137))
	err := ValidateTransaction(tx, &types.Header{Number: big.NewInt(3), GasLimit: 30_000_000}, signer, opts)
	if errors.Is(err, core.ErrTxTypeNotSupported) {
		t.Fatalf("rule must not apply before activation, got %v", err)
	}
	// Head 4: next block is 5, rule active.
	err = ValidateTransaction(tx, &types.Header{Number: big.NewInt(4), GasLimit: 30_000_000}, signer, opts)
	if !errors.Is(err, core.ErrTxTypeNotSupported) {
		t.Fatalf("expected ErrTxTypeNotSupported after activation, got %v", err)
	}
}

func TestTxTypeSetRepresentsMinervaType(t *testing.T) {
	set := TxTypes(types.LegacyTxType, types.MinervaPQTxType)
	if !set.Has(types.MinervaPQTxType) || !set.Has(types.LegacyTxType) {
		t.Fatal("expected both types present")
	}
	if set.Has(types.BlobTxType) || set.Has(0x7f) || set.Has(0xff) {
		t.Fatal("unexpected membership")
	}
}
