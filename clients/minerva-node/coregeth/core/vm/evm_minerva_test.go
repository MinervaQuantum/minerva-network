// Copyright 2026 The Minerva Authors
// This file is part of the Minerva CoreGeth fork.

package vm

import (
	"errors"
	"math/big"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/rawdb"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params/types/coregeth"
	"github.com/holiman/uint256"
)

// Init code that returns a one-byte runtime (STOP).
var minervaTestInitCode = common.FromHex("0x6001600c60003960016000f300")

func minervaTestEVM(statedb *state.StateDB, controlEnabled bool) *EVM {
	config := &coregeth.CoreGethChainConfig{ChainID: big.NewInt(77137), EIP161FBlock: big.NewInt(0)}
	if controlEnabled {
		config.MinervaAccountControlFBlock = big.NewInt(0)
	}
	return NewEVM(
		BlockContext{
			CanTransfer: func(StateDB, common.Address, *uint256.Int) bool { return true },
			Transfer:    func(StateDB, common.Address, common.Address, *uint256.Int) {},
			BlockNumber: big.NewInt(1),
			GasLimit:    30_000_000,
		},
		TxContext{},
		statedb,
		config,
		Config{},
	)
}

// A counterfactual Minerva account that has already sent native transactions
// (nonce > 0) can still be deployed by the canonical factory through CREATE2.
func TestMinervaFactoryCreate2AtAddressWithNonce(t *testing.T) {
	salt := uint256.NewInt(7)
	codeHash := crypto.Keccak256Hash(minervaTestInitCode)
	target := crypto.CreateAddress2(types.MinervaSystemAccountFactory, salt.Bytes32(), codeHash.Bytes())

	fresh := func(nonce uint64) *state.StateDB {
		statedb, _ := state.New(common.Hash{}, state.NewDatabase(rawdb.NewMemoryDatabase()), nil)
		statedb.SetNonce(target, nonce)
		statedb.SetBalance(target, uint256.NewInt(5))
		return statedb
	}

	// Factory, rule active, address has sent 3 transactions: deploys and keeps the nonce.
	statedb := fresh(3)
	_, addr, _, err := minervaTestEVM(statedb, true).Create2(AccountRef(types.MinervaSystemAccountFactory), minervaTestInitCode, 200_000, uint256.NewInt(0), salt)
	if err != nil {
		t.Fatalf("factory CREATE2 at used address: %v", err)
	}
	if addr != target || len(statedb.GetCode(target)) != 1 {
		t.Fatalf("code not deployed at %s", target)
	}
	if got := statedb.GetNonce(target); got != 3 {
		t.Fatalf("nonce must survive deployment: got %d want 3", got)
	}
	if statedb.GetBalance(target).Uint64() != 5 {
		t.Fatal("balance must survive deployment")
	}

	// Factory, rule active, nonce 1 (the self-deploying transaction bumped it): nonce stays 1.
	statedb = fresh(1)
	if _, _, _, err := minervaTestEVM(statedb, true).Create2(AccountRef(types.MinervaSystemAccountFactory), minervaTestInitCode, 200_000, uint256.NewInt(0), salt); err != nil {
		t.Fatalf("self-deploy case: %v", err)
	}
	if got := statedb.GetNonce(target); got != 1 {
		t.Fatalf("nonce after self-deploy: got %d want 1", got)
	}

	// Any other caller still collides (the address would differ anyway, so use a nonce'd address directly).
	other := common.HexToAddress("0x00000000000000000000000000000000000000AA")
	statedb = fresh(0)
	otherTarget := crypto.CreateAddress2(other, salt.Bytes32(), codeHash.Bytes())
	statedb.SetNonce(otherTarget, 2)
	if _, _, _, err := minervaTestEVM(statedb, true).Create2(AccountRef(other), minervaTestInitCode, 200_000, uint256.NewInt(0), salt); !errors.Is(err, ErrContractAddressCollision) {
		t.Fatalf("non-factory caller must collide, got %v", err)
	}

	// Factory, rule not active: upstream collision rule.
	statedb = fresh(3)
	if _, _, _, err := minervaTestEVM(statedb, false).Create2(AccountRef(types.MinervaSystemAccountFactory), minervaTestInitCode, 200_000, uint256.NewInt(0), salt); !errors.Is(err, ErrContractAddressCollision) {
		t.Fatalf("rule inactive must collide, got %v", err)
	}

	// Existing code always collides, factory or not.
	statedb = fresh(0)
	statedb.SetCode(target, []byte{0x00})
	if _, _, _, err := minervaTestEVM(statedb, true).Create2(AccountRef(types.MinervaSystemAccountFactory), minervaTestInitCode, 200_000, uint256.NewInt(0), salt); !errors.Is(err, ErrContractAddressCollision) {
		t.Fatalf("existing code must collide, got %v", err)
	}
}

// MINERVA_TX_CONTEXT returns the native envelope's authorization to contracts,
// all zero for other transactions, and does not exist before the activation.
func TestMinervaTxContextPrecompile(t *testing.T) {
	statedb, _ := state.New(common.Hash{}, state.NewDatabase(rawdb.NewMemoryDatabase()), nil)
	caller := AccountRef(common.HexToAddress("0xcafe"))
	auth := &types.MinervaPQAuth{
		Account:             common.HexToAddress("0x00000000000000000000000000000000000000ab"),
		FactorySalt:         common.HexToHash("0x99"),
		Algorithm:           types.MinervaPQAlgorithmMLDSA65,
		PublicKeyCommitment: common.HexToHash("0x1234"),
		PolicyVersion:       7,
	}

	evm := minervaTestEVM(statedb, true)
	evm.TxContext.MinervaPQ = auth
	ret, left, err := evm.Call(caller, MinervaTxContextPrecompileAddress, nil, 50_000, uint256.NewInt(0))
	if err != nil {
		t.Fatalf("call: %v", err)
	}
	if len(ret) != 160 {
		t.Fatalf("expected 5 ABI words, got %d bytes", len(ret))
	}
	if got := common.BytesToAddress(ret[0:32]); got != auth.Account {
		t.Fatalf("account %s, want %s", got.Hex(), auth.Account.Hex())
	}
	if got := common.BytesToHash(ret[32:64]); got != auth.PublicKeyCommitment {
		t.Fatalf("commitment %s", got.Hex())
	}
	if ret[95] != auth.Algorithm || common.BytesToHash(ret[64:96]) != common.HexToHash("0x01") {
		t.Fatalf("algorithm word %x", ret[64:96])
	}
	if common.BytesToHash(ret[96:128]) != common.HexToHash("0x07") {
		t.Fatalf("policy version word %x", ret[96:128])
	}
	if got := common.BytesToHash(ret[128:160]); got != auth.FactorySalt {
		t.Fatalf("factory salt %s", got.Hex())
	}
	if 50_000-left != minervaTxContextGas {
		t.Fatalf("gas used %d, want %d", 50_000-left, minervaTxContextGas)
	}

	// Not a native transaction: zeros.
	evm.TxContext.MinervaPQ = nil
	ret, _, err = evm.Call(caller, MinervaTxContextPrecompileAddress, nil, 50_000, uint256.NewInt(0))
	if err != nil || len(ret) != 160 || common.BytesToHash(ret[32:64]) != (common.Hash{}) {
		t.Fatalf("non-native context should be zero: %x %v", ret, err)
	}
	found := false
	for _, addr := range evm.ActivePrecompiles() {
		if addr == MinervaTxContextPrecompileAddress {
			found = true
		}
	}
	if !found {
		t.Fatalf("MINERVA_TX_CONTEXT missing from ActivePrecompiles")
	}

	// Before the activation the address is an empty account.
	disabled := minervaTestEVM(statedb, false)
	disabled.TxContext.MinervaPQ = auth
	if _, ok := disabled.precompile(MinervaTxContextPrecompileAddress); ok {
		t.Fatalf("precompile must not exist before the activation")
	}
	ret, _, err = disabled.Call(caller, MinervaTxContextPrecompileAddress, nil, 50_000, uint256.NewInt(0))
	if err != nil || len(ret) != 0 {
		t.Fatalf("pre-activation call should return nothing: %x %v", ret, err)
	}
}

