// Copyright 2026 The Minerva Authors
// This file is part of the Minerva Network CoreGeth fork.

package ethapi

import (
	"context"
	"errors"
	"math/big"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/consensus/beacon"
	"github.com/ethereum/go-ethereum/consensus/ethash"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/params"
	"github.com/ethereum/go-ethereum/params/types/genesisT"
	"github.com/ethereum/go-ethereum/params/vars"
	"github.com/ethereum/go-ethereum/rpc"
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

// The account-state views: a fresh address is a counterfactual Minerva account, deployed code
// without a control record is just a contract, and on a chain without the native-only fork the
// network still admits ECDSA control.
func TestMinervaAccountStateViews(t *testing.T) {
	accounts := newAccounts(2)
	contract := common.HexToAddress("0x00000000000000000000000000000000000000c0")
	genesis := &genesisT.Genesis{
		Config: params.TestChainConfig,
		Alloc: genesisT.GenesisAlloc{
			accounts[0].addr: {Balance: big.NewInt(vars.Ether)},
			contract:         {Balance: big.NewInt(0), Code: []byte{0x60, 0x00, 0x60, 0x00, 0xf3}},
		},
	}
	backend := newTestBackend(t, 2, genesis, beacon.New(ethash.NewFaker()), func(i int, b *core.BlockGen) {})
	api := NewMinervaTransactionAPI(backend)
	ctx := context.Background()

	fresh, err := api.GetSmartAccountDeploymentState(ctx, accounts[1].addr, nil)
	if err != nil {
		t.Fatalf("GetSmartAccountDeploymentState: %v", err)
	}
	if fresh.Deployed || fresh.HasControlRecord || fresh.CodeSize != 0 || fresh.BlockNumber != 2 {
		t.Fatalf("fresh address: %+v", fresh)
	}
	if fresh.Factory != types.MinervaSystemAccountFactory {
		t.Fatalf("factory: %s", fresh.Factory.Hex())
	}

	deployed, err := api.GetSmartAccountDeploymentState(ctx, contract, nil)
	if err != nil {
		t.Fatalf("GetSmartAccountDeploymentState(contract): %v", err)
	}
	if !deployed.Deployed || deployed.HasControlRecord || deployed.CodeSize != 5 {
		t.Fatalf("contract address: %+v", deployed)
	}

	mode, err := api.GetAccountSecurityMode(ctx, accounts[1].addr, nil)
	if err != nil {
		t.Fatalf("GetAccountSecurityMode: %v", err)
	}
	// params.TestChainConfig has no minervaNativeOnly fork: ECDSA control is still possible.
	if mode.PQRequired || mode.Mode != "Legacy Compatible" || mode.RegistryMode != nil || !mode.LegacyCompatibilityPossible || mode.Evidence != "counterfactual-assumed" {
		t.Fatalf("fresh security mode: %+v", mode)
	}
	contractMode, err := api.GetAccountSecurityMode(ctx, contract, nil)
	if err != nil {
		t.Fatalf("GetAccountSecurityMode(contract): %v", err)
	}
	if contractMode.Mode != "Contract (no control record)" || contractMode.Evidence != "contract-code" || contractMode.VerifiedMinervaAccount || contractMode.LegacyCompatibilityPossible {
		t.Fatalf("contract security mode: %+v", contractMode)
	}

	readiness, err := api.GetAccountReadiness(ctx, accounts[1].addr, nil)
	if err != nil {
		t.Fatalf("GetAccountReadiness: %v", err)
	}
	if readiness.AccountType != "Counterfactual Minerva Account" || readiness.Readiness != nil || !readiness.ECDSAControl || readiness.PQRequired || readiness.Deployed {
		t.Fatalf("fresh readiness: %+v", readiness)
	}
	contractReadiness, err := api.GetAccountReadiness(ctx, contract, nil)
	if err != nil {
		t.Fatalf("GetAccountReadiness(contract): %v", err)
	}
	if contractReadiness.AccountType != "Contract" || !contractReadiness.Deployed || contractReadiness.VerifiedMinervaAccount {
		t.Fatalf("contract readiness: %+v", contractReadiness)
	}

	// A historical block is honoured.
	genesisView, err := api.GetSmartAccountDeploymentState(ctx, contract, &[]rpc.BlockNumberOrHash{rpc.BlockNumberOrHashWithNumber(0)}[0])
	if err != nil {
		t.Fatalf("GetSmartAccountDeploymentState(genesis): %v", err)
	}
	if genesisView.BlockNumber != 0 || !genesisView.Deployed {
		t.Fatalf("genesis view: %+v", genesisView)
	}
}
