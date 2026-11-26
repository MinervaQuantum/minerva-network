// Copyright 2026 The Minerva Authors
// This file is part of the Minerva CoreGeth fork.

package core

import (
	"math/big"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/rawdb"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/params/types/goethereum"
	"github.com/holiman/uint256"
)

// applyMinervaTransfer runs a plain value transfer under EIP-1559 and returns
// what the coinbase earned and what the sender paid.
func applyMinervaTransfer(t *testing.T, emissionEnabled bool, baseFee, tipCap, feeCap int64) (coinbaseGain, senderPaid *uint256.Int) {
	t.Helper()
	config := &goethereum.ChainConfig{ChainID: big.NewInt(77137), BerlinBlock: big.NewInt(0), LondonBlock: big.NewInt(0)}
	if emissionEnabled {
		config.MinervaEmissionBlock = big.NewInt(0)
	}
	sender := common.HexToAddress("0x1111")
	to := common.HexToAddress("0x2222")
	coinbase := common.HexToAddress("0xc0ffee")
	statedb, _ := state.New(common.Hash{}, state.NewDatabase(rawdb.NewMemoryDatabase()), nil)
	statedb.SetBalance(sender, uint256.NewInt(1_000_000_000_000))

	evm := vm.NewEVM(
		vm.BlockContext{CanTransfer: CanTransfer, Transfer: Transfer, BlockNumber: big.NewInt(1), BaseFee: big.NewInt(baseFee), Coinbase: coinbase, GasLimit: 30_000_000},
		vm.TxContext{Origin: sender, GasPrice: big.NewInt(baseFee + tipCap)},
		statedb, config, vm.Config{},
	)
	msg := &Message{
		From: sender, To: &to, Value: big.NewInt(1), GasLimit: 21_000,
		GasPrice: big.NewInt(baseFee + tipCap), GasFeeCap: big.NewInt(feeCap), GasTipCap: big.NewInt(tipCap),
	}
	before := statedb.GetBalance(sender).Clone()
	res, err := ApplyMessage(evm, msg, new(GasPool).AddGas(30_000_000))
	if err != nil {
		t.Fatalf("ApplyMessage: %v", err)
	}
	if res.UsedGas != 21_000 {
		t.Fatalf("gas used %d", res.UsedGas)
	}
	paid := new(uint256.Int).Sub(before, statedb.GetBalance(sender))
	paid.Sub(paid, uint256.NewInt(1)) // the transferred value
	return statedb.GetBalance(coinbase), paid
}

// Decision D8: with the Minerva emission rules the block producer receives the
// priority fee plus 30 % of the base fee; 70 % of the base fee is burned. Without
// the activation the standard EIP-1559 rule (base fee fully burned) applies.
func TestMinervaBaseFeeSplit(t *testing.T) {
	const baseFee, tip, feeCap = 1_000, 500, 3_000
	gain, paid := applyMinervaTransfer(t, true, baseFee, tip, feeCap)
	wantTip := uint256.NewInt(21_000 * tip)
	wantShare := uint256.NewInt(21_000 * baseFee * 3 / 10)
	if want := new(uint256.Int).Add(wantTip, wantShare); gain.Cmp(want) != 0 {
		t.Fatalf("coinbase gain %s, want %s (tip %s + 30%% base fee %s)", gain, want, wantTip, wantShare)
	}
	if want := uint256.NewInt(21_000 * (baseFee + tip)); paid.Cmp(want) != 0 {
		t.Fatalf("sender paid %s, want %s", paid, want)
	}
	burned := new(uint256.Int).Sub(paid, gain)
	if want := uint256.NewInt(21_000 * baseFee * 7 / 10); burned.Cmp(want) != 0 {
		t.Fatalf("burned %s, want 70%% of the base fee %s", burned, want)
	}

	gain, paid = applyMinervaTransfer(t, false, baseFee, tip, feeCap)
	if gain.Cmp(wantTip) != 0 {
		t.Fatalf("pre-activation coinbase gain %s, want the tip only %s", gain, wantTip)
	}
	if burned := new(uint256.Int).Sub(paid, gain); burned.Cmp(uint256.NewInt(21_000*baseFee)) != 0 {
		t.Fatalf("pre-activation burned %s, want the whole base fee", burned)
	}
}

func TestMinervaBaseFeeMinerShareRounding(t *testing.T) {
	if got := MinervaBaseFeeMinerShare(big.NewInt(1), 1); !got.IsZero() {
		t.Fatalf("1 wei base fee over 1 gas must round down to zero, got %s", got)
	}
	if got := MinervaBaseFeeMinerShare(big.NewInt(7), 1_000); got.Uint64() != 2_100 {
		t.Fatalf("7*1000*0.3 = 2100, got %s", got)
	}
	if got := MinervaBaseFeeMinerShare(nil, 1_000); !got.IsZero() {
		t.Fatalf("nil base fee must be zero, got %s", got)
	}
}
