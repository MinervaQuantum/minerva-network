// Copyright 2026 The Minerva Authors
// This file is part of the Minerva CoreGeth fork.

package core

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"math/big"
	"os"
	"path/filepath"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/rawdb"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/crypto/hashladder"
	"github.com/ethereum/go-ethereum/params/types/goethereum"
	"github.com/holiman/uint256"
)

var hlTestSeed = crypto.Keccak256([]byte("minerva hash-ladder consensus test"))

// hlAccountKey is the 72-byte algorithm-2 account key: MHL-1 public key || startNonce.
func hlAccountKey(t *testing.T, seed []byte, startNonce uint64) []byte {
	t.Helper()
	pk, err := hashladder.GenerateKey(seed)
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	key := make([]byte, 0, types.HashLadderKeySize)
	key = append(key, pk...)
	return binary.BigEndian.AppendUint64(key, startNonce)
}

// hlTx builds and signs an algorithm-2 transaction with leaf idx.
func hlTx(t *testing.T, seed []byte, key []byte, account common.Address, nonce uint64, policyVersion uint32, idx uint32) *types.Transaction {
	t.Helper()
	target := common.HexToAddress("0x000000000000000000000000000000000000dEaD")
	qtx := &types.MinervaPQTx{
		ChainID:       big.NewInt(77137),
		Nonce:         nonce,
		GasTipCap:     big.NewInt(1),
		GasFeeCap:     big.NewInt(1),
		Gas:           50_000,
		Account:       account,
		To:            &target,
		Value:         big.NewInt(123),
		PQAlgorithm:   types.MinervaPQAlgorithmHashLadder1,
		PQPublicKey:   key,
		PolicyVersion: policyVersion,
	}
	signer := types.NewEIP1559Signer(big.NewInt(77137))
	hash := signer.Hash(types.NewTx(qtx))
	sig, err := hashladder.Sign(seed, idx, hash.Bytes(), []byte(types.MinervaPQTxContext))
	if err != nil {
		t.Fatalf("Sign: %v", err)
	}
	qtx.PQSignature = sig
	return types.NewTx(qtx)
}

func TestMinervaHashLadderSender(t *testing.T) {
	signer := types.NewEIP1559Signer(big.NewInt(77137))
	key := hlAccountKey(t, hlTestSeed, 0)
	account := types.MinervaHashLadderAccountAddress(key, common.Hash{})

	// Leaf equals nonce minus startNonce: accepted, sender is the account.
	from, err := types.Sender(signer, hlTx(t, hlTestSeed, key, account, 3, 0, 3))
	if err != nil || from != account {
		t.Fatalf("valid algorithm-2 tx rejected: from %s err %v", from, err)
	}
	// Any other leaf for that nonce is rejected, so a leaf cannot be replayed at a later nonce.
	if _, err := types.Sender(signer, hlTx(t, hlTestSeed, key, account, 4, 0, 3)); !errors.Is(err, types.ErrInvalidMinervaPQAuth) {
		t.Fatalf("leaf 3 at nonce 4 accepted: %v", err)
	}
	// The ML-DSA account address for the same bytes is not this key's account.
	wrong := types.MinervaPQAccountAddress(key, common.Hash{})
	if _, err := types.Sender(signer, hlTx(t, hlTestSeed, key, wrong, 0, 0, 0)); !errors.Is(err, types.ErrInvalidMinervaPQAuth) {
		t.Fatalf("algorithm-2 key accepted for a foreign counterfactual address: %v", err)
	}
	// Tampering with the signed body invalidates the signature.
	tx := hlTx(t, hlTestSeed, key, account, 1, 0, 1)
	auth, _ := tx.MinervaPQ()
	bad := &types.MinervaPQTx{ChainID: big.NewInt(77137), Nonce: 1, GasTipCap: big.NewInt(1), GasFeeCap: big.NewInt(1), Gas: 50_000,
		Account: account, To: tx.To(), Value: big.NewInt(999), PQAlgorithm: types.MinervaPQAlgorithmHashLadder1, PQPublicKey: key, PQSignature: auth.Signature}
	if _, err := types.Sender(signer, types.NewTx(bad)); !errors.Is(err, types.ErrInvalidMinervaPQAuth) {
		t.Fatalf("tampered value accepted: %v", err)
	}
}

func TestMinervaHashLadderStartNonce(t *testing.T) {
	signer := types.NewEIP1559Signer(big.NewInt(77137))
	key := hlAccountKey(t, hlTestSeed, 10)
	account := common.HexToAddress("0x00000000000000000000000000000000000a11ce")

	// A rotated-in key (policy version >= 1) with startNonce 10: nonce 12 uses leaf 2.
	if _, err := types.Sender(signer, hlTx(t, hlTestSeed, key, account, 12, 1, 2)); err != nil {
		t.Fatalf("leaf 2 at nonce 12 with startNonce 10 rejected: %v", err)
	}
	// Below startNonce the key cannot sign at all.
	if _, err := types.Sender(signer, hlTx(t, hlTestSeed, key, account, 9, 1, 0)); !errors.Is(err, types.ErrInvalidMinervaPQAuth) {
		t.Fatalf("nonce below startNonce accepted: %v", err)
	}
	// startNonce is inside the signed key: changing it changes the commitment and breaks the signature.
	tx := hlTx(t, hlTestSeed, key, account, 12, 1, 2)
	auth, _ := tx.MinervaPQ()
	moved := append([]byte{}, key...)
	binary.BigEndian.PutUint64(moved[hashladder.PublicKeySize:], 11)
	re := &types.MinervaPQTx{ChainID: big.NewInt(77137), Nonce: 12, GasTipCap: big.NewInt(1), GasFeeCap: big.NewInt(1), Gas: 50_000,
		Account: account, To: tx.To(), Value: tx.Value(), PQAlgorithm: types.MinervaPQAlgorithmHashLadder1, PQPublicKey: moved, PolicyVersion: 1, PQSignature: auth.Signature}
	if _, err := types.Sender(signer, types.NewTx(re)); !errors.Is(err, types.ErrInvalidMinervaPQAuth) {
		t.Fatalf("re-labelled startNonce accepted: %v", err)
	}
}

func hlPreCheck(t *testing.T, statedb *state.StateDB, tx *types.Transaction, forkAt *big.Int) error {
	t.Helper()
	config := &goethereum.ChainConfig{ChainID: big.NewInt(77137), MinervaAccountControlBlock: big.NewInt(0), MinervaHashLadderBlock: forkAt}
	signer := types.NewEIP1559Signer(big.NewInt(77137))
	msg, err := TransactionToMessage(tx, signer, big.NewInt(0))
	if err != nil {
		t.Fatalf("TransactionToMessage: %v", err)
	}
	evm := vm.NewEVM(
		vm.BlockContext{CanTransfer: CanTransfer, Transfer: Transfer, BlockNumber: big.NewInt(1), Time: 0, BaseFee: big.NewInt(0), GasLimit: 30_000_000},
		NewEVMTxContext(msg), statedb, config, vm.Config{},
	)
	return NewStateTransition(evm, msg, new(GasPool).AddGas(30_000_000)).preCheck()
}

func TestMinervaHashLadderForkGate(t *testing.T) {
	key := hlAccountKey(t, hlTestSeed, 0)
	account := types.MinervaHashLadderAccountAddress(key, common.Hash{})
	statedb, _ := state.New(types.EmptyRootHash, state.NewDatabase(rawdb.NewMemoryDatabase()), nil)
	statedb.SetBalance(account, uint256.NewInt(1e18))
	tx := hlTx(t, hlTestSeed, key, account, 0, 0, 0)

	if err := hlPreCheck(t, statedb, tx, nil); !errors.Is(err, ErrMinervaControlAlgorithm) {
		t.Fatalf("algorithm 2 accepted without the fork: %v", err)
	}
	if err := hlPreCheck(t, statedb, tx, big.NewInt(2)); !errors.Is(err, ErrMinervaControlAlgorithm) {
		t.Fatalf("algorithm 2 accepted before the fork block: %v", err)
	}
	if err := hlPreCheck(t, statedb, tx, big.NewInt(1)); err != nil {
		t.Fatalf("algorithm 2 rejected at the fork block: %v", err)
	}
}

// genesisCode returns the code of a system contract from the mainnet genesis, so
// the factory runs against the exact registries mainnet has.
func genesisCode(t *testing.T, addr string) []byte {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "config", "minerva-mainnet", "genesis.json"))
	if err != nil {
		t.Fatalf("read mainnet genesis: %v", err)
	}
	var g struct {
		Alloc map[string]struct {
			Code string `json:"code"`
		} `json:"alloc"`
	}
	if err := json.Unmarshal(raw, &g); err != nil {
		t.Fatalf("parse genesis: %v", err)
	}
	for k, v := range g.Alloc {
		if common.HexToAddress(k) == common.HexToAddress(addr) {
			return common.FromHex(v.Code)
		}
	}
	t.Fatalf("no genesis code for %s", addr)
	return nil
}

func abiBytes(b []byte) []byte {
	out := common.LeftPadBytes(big.NewInt(int64(len(b))).Bytes(), 32)
	padded := make([]byte, (len(b)+31)/32*32)
	copy(padded, b)
	return append(out, padded...)
}

// TestMinervaHashLadderForkInstallsFactory runs the factory the fork installs: its
// getAddress agrees with the node's derivation, and createAccount deploys at an
// address that already sent transactions while keeping its nonce, which the leaf
// rule depends on.
func TestMinervaHashLadderForkInstallsFactory(t *testing.T) {
	z := big.NewInt(0) // every fork through London at block 0, as on mainnet
	config := &goethereum.ChainConfig{ChainID: big.NewInt(77137), HomesteadBlock: z, EIP150Block: z, EIP155Block: z, EIP158Block: z,
		ByzantiumBlock: z, ConstantinopleBlock: z, PetersburgBlock: z, IstanbulBlock: z, BerlinBlock: z, LondonBlock: z,
		MinervaAccountControlBlock: z, MinervaHashLadderBlock: big.NewInt(5)}
	statedb, _ := state.New(types.EmptyRootHash, state.NewDatabase(rawdb.NewMemoryDatabase()), nil)
	for _, a := range []string{"0x0000000000000000000000000000000000000201", "0x0000000000000000000000000000000000000202", "0x0000000000000000000000000000000000000204"} {
		statedb.SetCode(common.HexToAddress(a), genesisCode(t, a))
	}

	ApplyMinervaHashLadderFork(config, 4, statedb)
	if len(statedb.GetCode(types.MinervaSystemHashLadderAccountFactory)) != 0 {
		t.Fatal("factory installed before the fork block")
	}
	ApplyMinervaHashLadderFork(config, 5, statedb)
	if len(statedb.GetCode(types.MinervaSystemHashLadderAccountFactory)) == 0 {
		t.Fatal("factory not installed at the fork block")
	}

	key := hlAccountKey(t, hlTestSeed, 0)
	salt := common.Hash{}
	want := types.MinervaHashLadderAccountAddress(key, salt)
	statedb.SetNonce(want, 7) // the counterfactual account already sent 7 transactions

	evm := vm.NewEVM(vm.BlockContext{CanTransfer: CanTransfer, Transfer: Transfer, BlockNumber: big.NewInt(6), BaseFee: big.NewInt(0), GasLimit: 30_000_000},
		vm.TxContext{}, statedb, config, vm.Config{})
	args := append(append(append([]byte{}, salt.Bytes()...), common.LeftPadBytes([]byte{0x40}, 32)...), abiBytes(key)...)

	getAddress := append(crypto.Keccak256([]byte("getAddress(bytes32,bytes)"))[:4], args...)
	out, _, err := evm.StaticCall(vm.AccountRef(common.Address{1}), types.MinervaSystemHashLadderAccountFactory, getAddress, 1_000_000)
	if err != nil {
		t.Fatalf("getAddress: %v", err)
	}
	if got := common.BytesToAddress(out); got != want {
		t.Fatalf("factory getAddress %s, node derivation %s", got, want)
	}

	create := append(crypto.Keccak256([]byte("createAccount(bytes32,bytes)"))[:4], args...)
	out, _, err = evm.Call(vm.AccountRef(common.Address{1}), types.MinervaSystemHashLadderAccountFactory, create, 5_000_000, uint256.NewInt(0))
	if err != nil {
		t.Fatalf("createAccount: %v", err)
	}
	if got := common.BytesToAddress(out); got != want {
		t.Fatalf("createAccount deployed at %s, want %s", got, want)
	}
	if len(statedb.GetCode(want)) == 0 {
		t.Fatal("no code at the deployed account")
	}
	if n := statedb.GetNonce(want); n != 7 {
		t.Fatalf("deployment changed the account nonce to %d, want 7", n)
	}
	rec := ReadMinervaAccountControl(statedb, want)
	if !rec.Exists || rec.Algorithm != types.MinervaPQAlgorithmHashLadder1 || rec.Commitment != crypto.Keccak256Hash(key) || rec.PolicyVersion != 0 {
		t.Fatalf("control record after deployment: %+v", rec)
	}
}

// TestMinervaHashLadderSDKTransactions decodes algorithm-2 transactions signed by
// @minervaquantum/pq-native-tx (scripts/hash-ladder-tx-vectors.ts) and verifies them
// with the node's sender rules: the wallet path and consensus agree byte for byte.
func TestMinervaHashLadderSDKTransactions(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("testdata", "hash-ladder-sdk-txs.json"))
	if err != nil {
		t.Fatalf("read SDK vectors: %v", err)
	}
	var vf struct {
		InitialKey     string `json:"initialKey"`
		InitialAccount string `json:"initialAccount"`
		Cases          []struct {
			Name           string `json:"name"`
			Account        string `json:"account"`
			SigningHash    string `json:"signingHash"`
			RawTransaction string `json:"rawTransaction"`
		} `json:"cases"`
	}
	if err := json.Unmarshal(raw, &vf); err != nil {
		t.Fatalf("parse SDK vectors: %v", err)
	}
	if got, want := types.MinervaHashLadderAccountAddress(common.FromHex(vf.InitialKey), common.Hash{}), common.HexToAddress(vf.InitialAccount); got != want {
		t.Fatalf("address derivation: node %s, SDK %s", got, want)
	}
	signer := types.NewEIP1559Signer(big.NewInt(77137))
	for _, c := range vf.Cases {
		var tx types.Transaction
		if err := tx.UnmarshalBinary(common.FromHex(c.RawTransaction)); err != nil {
			t.Fatalf("%s: decode: %v", c.Name, err)
		}
		if got := signer.Hash(&tx); got != common.HexToHash(c.SigningHash) {
			t.Fatalf("%s: signing hash node %s, SDK %s", c.Name, got, c.SigningHash)
		}
		from, err := types.Sender(signer, &tx)
		if err != nil {
			t.Fatalf("%s: node rejected an SDK-signed transaction: %v", c.Name, err)
		}
		if from != common.HexToAddress(c.Account) {
			t.Fatalf("%s: sender %s, SDK account %s", c.Name, from, c.Account)
		}
	}
}
