// Copyright 2026 The Minerva Authors
// This file is part of the Minerva Network CoreGeth fork.

package ethapi

import (
	"context"
	"errors"
	"math/big"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
)

func TestMinervaSendRawPQTransactionRejectsLegacyEnvelope(t *testing.T) {
	legacy := types.NewTransaction(
		0,
		common.HexToAddress("0x000000000000000000000000000000000000dEaD"),
		big.NewInt(1),
		21_000,
		big.NewInt(1),
		nil,
	)
	input, err := legacy.MarshalBinary()
	if err != nil {
		t.Fatalf("MarshalBinary: %v", err)
	}

	_, err = NewMinervaTransactionAPI(nil).SendRawPQTransaction(context.Background(), input)
	if !errors.Is(err, types.ErrTxTypeNotSupported) {
		t.Fatalf("expected ErrTxTypeNotSupported, got %v", err)
	}
}

func TestSendRawTransactionRejectsLegacyEnvelopeWhenEOATxsDisabled(t *testing.T) {
	t.Setenv("MINERVA_EOA_TXS", "0")
	legacy := types.NewTransaction(
		0,
		common.HexToAddress("0x000000000000000000000000000000000000dEaD"),
		big.NewInt(1),
		21_000,
		big.NewInt(1),
		nil,
	)
	input, err := legacy.MarshalBinary()
	if err != nil {
		t.Fatalf("MarshalBinary: %v", err)
	}

	_, err = (&TransactionAPI{}).SendRawTransaction(context.Background(), input)
	if !errors.Is(err, types.ErrTxTypeNotSupported) {
		t.Fatalf("expected ErrTxTypeNotSupported, got %v", err)
	}
}
