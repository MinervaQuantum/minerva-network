// Copyright 2026 The Minerva Authors
// This file is part of the Minerva CoreGeth fork.

package core

import (
	"crypto/rand"
	"errors"
	"math/big"
	"testing"

	circlmldsa65 "github.com/cloudflare/circl/sign/mldsa/mldsa65"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/rawdb"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params/types/goethereum"
	"github.com/holiman/uint256"
)

type minervaTestKey struct {
	pk *circlmldsa65.PublicKey
	sk *circlmldsa65.PrivateKey
}

func newMinervaTestKey(t *testing.T) minervaTestKey {
	t.Helper()
	pk, sk, err := circlmldsa65.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	return minervaTestKey{pk: pk, sk: sk}
}

func minervaSignedTx(t *testing.T, signer types.Signer, key minervaTestKey, account common.Address, salt common.Hash, policyVersion uint32) *types.Transaction {
	t.Helper()
	target := common.HexToAddress("0x000000000000000000000000000000000000dEaD")
	qtx := &types.MinervaPQTx{
		ChainID:       big.NewInt(77137),
		Nonce:         0,
		GasTipCap:     big.NewInt(1),
		GasFeeCap:     big.NewInt(1),
		Gas:           50_000,
		Account:       account,
		FactorySalt:   salt,
		To:            &target,
		Value:         big.NewInt(123),
		PQAlgorithm:   types.MinervaPQAlgorithmMLDSA65,
		PQPublicKey:   key.pk.Bytes(),
		PolicyVersion: policyVersion,
	}
	hash := signer.Hash(types.NewTx(qtx))
	sig := make([]byte, circlmldsa65.SignatureSize)
	if err := circlmldsa65.SignTo(key.sk, hash.Bytes(), []byte(types.MinervaPQTxContext), false, sig); err != nil {
		t.Fatalf("SignTo: %v", err)
	}
	qtx.PQSignature = sig
	return types.NewTx(qtx)
}

func setMinervaControlRecord(statedb *state.StateDB, account common.Address, rec MinervaAccountControl) {
	base := MinervaAccountControlSlot(account)
	next := common.BigToHash(new(big.Int).Add(base.Big(), common.Big1))
	commitment, packed := PackMinervaAccountControl(rec)
	statedb.SetState(types.MinervaSystemAccountControlRegistry, base, commitment)
	statedb.SetState(types.MinervaSystemAccountControlRegistry, next, packed)
}

func minervaPreCheck(t *testing.T, statedb *state.StateDB, tx *types.Transaction, controlEnabled bool) error {
	t.Helper()
	config := &goethereum.ChainConfig{ChainID: big.NewInt(77137)}
	if controlEnabled {
		config.MinervaAccountControlBlock = big.NewInt(0)
	}
	signer := types.NewEIP1559Signer(big.NewInt(77137))
	msg, err := TransactionToMessage(tx, signer, big.NewInt(0))
	if err != nil {
		t.Fatalf("TransactionToMessage: %v", err)
	}
	evm := vm.NewEVM(
		vm.BlockContext{CanTransfer: CanTransfer, Transfer: Transfer, BlockNumber: big.NewInt(1), Time: 0, BaseFee: big.NewInt(0), GasLimit: 30_000_000},
		NewEVMTxContext(msg),
		statedb,
		config,
		vm.Config{},
	)
	return NewStateTransition(evm, msg, new(GasPool).AddGas(30_000_000)).preCheck()
}

// The adversarial test from the Minerva review: after rotation to key B, the
// original key A must not regain control through native validation.
func TestMinervaRotatedOutKeyIsRejectedOnNativePath(t *testing.T) {
	keyA, keyB := newMinervaTestKey(t), newMinervaTestKey(t)
	salt := common.HexToHash("0x42")
	account := types.MinervaPQAccountAddress(keyA.pk.Bytes(), salt)
	signer := types.NewEIP1559Signer(big.NewInt(77137))

	statedb, _ := state.New(common.Hash{}, state.NewDatabase(rawdb.NewMemoryDatabase()), nil)
	statedb.SetCode(account, []byte{0x60, 0x00})
	statedb.SetBalance(account, uint256.NewInt(1_000_000_000))
	// rotatePQKey happened: the registry commits to key B at policy version 1.
	setMinervaControlRecord(statedb, account, MinervaAccountControl{
		Commitment:    crypto.Keccak256Hash(keyB.pk.Bytes()),
		Algorithm:     types.MinervaPQAlgorithmMLDSA65,
		PolicyVersion: 1,
		Exists:        true,
	})

	// Key A with the old policy version: rejected as stale.
	txA := minervaSignedTx(t, signer, keyA, account, salt, 0)
	if err := minervaPreCheck(t, statedb, txA, true); !errors.Is(err, ErrMinervaStaleControlKey) {
		t.Fatalf("expected ErrMinervaStaleControlKey for rotated-out key, got %v", err)
	}
	// Key A claiming the new policy version: still rejected, the key is wrong.
	txA1 := minervaSignedTx(t, signer, keyA, account, salt, 1)
	if err := minervaPreCheck(t, statedb, txA1, true); !errors.Is(err, ErrMinervaStaleControlKey) {
		t.Fatalf("expected ErrMinervaStaleControlKey for rotated-out key at v1, got %v", err)
	}
	// The new key B, carrying the original address at policy version 1, is the
	// account's current control key and is accepted.
	txB := minervaSignedTxFor(t, signer, keyB, account, salt, 1)
	if err := minervaPreCheck(t, statedb, txB, true); err != nil {
		t.Fatalf("new key at policy version 1 should pass: %v", err)
	}
	// Key B at policy version 0 fails the CREATE2 binding during sender derivation.
	if _, err := TransactionToMessage(minervaSignedTxFor(t, signer, keyB, account, salt, 0), signer, big.NewInt(0)); !errors.Is(err, types.ErrInvalidMinervaPQAuth) {
		t.Fatalf("key B at policy version 0 must fail the CREATE2 binding: %v", err)
	}
	// Key B at a wrong policy version is rejected by the registry check.
	if err := minervaPreCheck(t, statedb, minervaSignedTxFor(t, signer, keyB, account, salt, 2), true); !errors.Is(err, ErrMinervaPolicyVersion) {
		t.Fatalf("wrong policy version should fail: %v", err)
	}
	// Without the Minerva account-control activation the old behaviour remains
	// (documented as the Minerva testnet limitation), and policy versions above 0 are meaningless.
	if err := minervaPreCheck(t, statedb, txA, false); err != nil {
		t.Fatalf("pre-activation networks accept the CREATE2 binding only, got %v", err)
	}
	if err := minervaPreCheck(t, statedb, txB, false); !errors.Is(err, ErrMinervaPolicyVersion) {
		t.Fatalf("pre-activation networks must reject policy version 1, got %v", err)
	}
}

// minervaSignedTxFor signs a native transaction for an explicit account address
// (needed after rotation, when the key no longer derives the address).
func minervaSignedTxFor(t *testing.T, signer types.Signer, key minervaTestKey, account common.Address, salt common.Hash, policyVersion uint32) *types.Transaction {
	t.Helper()
	return minervaSignedTx(t, signer, key, account, salt, policyVersion)
}

func TestMinervaAccountControlLifecycle(t *testing.T) {
	keyA := newMinervaTestKey(t)
	salt := common.HexToHash("0x42")
	account := types.MinervaPQAccountAddress(keyA.pk.Bytes(), salt)
	signer := types.NewEIP1559Signer(big.NewInt(77137))
	commitmentA := crypto.Keccak256Hash(keyA.pk.Bytes())

	fresh := func() *state.StateDB {
		statedb, _ := state.New(common.Hash{}, state.NewDatabase(rawdb.NewMemoryDatabase()), nil)
		statedb.SetBalance(account, uint256.NewInt(1_000_000_000))
		return statedb
	}

	// Counterfactual account: CREATE2 binding, policy version 0 only.
	if err := minervaPreCheck(t, fresh(), minervaSignedTx(t, signer, keyA, account, salt, 0), true); err != nil {
		t.Fatalf("counterfactual v0 should pass: %v", err)
	}
	if err := minervaPreCheck(t, fresh(), minervaSignedTx(t, signer, keyA, account, salt, 1), true); !errors.Is(err, ErrMinervaPolicyVersion) {
		t.Fatalf("counterfactual v1 should fail with ErrMinervaPolicyVersion: %v", err)
	}

	// Deployed account without a record: rejected.
	deployed := fresh()
	deployed.SetCode(account, []byte{0x60, 0x00})
	if err := minervaPreCheck(t, deployed, minervaSignedTx(t, signer, keyA, account, salt, 0), true); !errors.Is(err, ErrMinervaControlRecordMissing) {
		t.Fatalf("deployed without record should fail: %v", err)
	}

	// Deployed account with a matching record: accepted; wrong version or algorithm: rejected.
	setMinervaControlRecord(deployed, account, MinervaAccountControl{Commitment: commitmentA, Algorithm: types.MinervaPQAlgorithmMLDSA65, PolicyVersion: 2, Exists: true})
	if err := minervaPreCheck(t, deployed, minervaSignedTx(t, signer, keyA, account, salt, 2), true); err != nil {
		t.Fatalf("matching record should pass: %v", err)
	}
	if err := minervaPreCheck(t, deployed, minervaSignedTx(t, signer, keyA, account, salt, 1), true); !errors.Is(err, ErrMinervaPolicyVersion) {
		t.Fatalf("old policy version should fail: %v", err)
	}
	setMinervaControlRecord(deployed, account, MinervaAccountControl{Commitment: commitmentA, Algorithm: 2, PolicyVersion: 2, Exists: true})
	if err := minervaPreCheck(t, deployed, minervaSignedTx(t, signer, keyA, account, salt, 2), true); !errors.Is(err, ErrMinervaControlAlgorithm) {
		t.Fatalf("algorithm mismatch should fail: %v", err)
	}
}

func TestMinervaAccountControlStorageLayoutRoundTrip(t *testing.T) {
	statedb, _ := state.New(common.Hash{}, state.NewDatabase(rawdb.NewMemoryDatabase()), nil)
	account := common.HexToAddress("0x1234567890123456789012345678901234567890")
	want := MinervaAccountControl{Commitment: common.HexToHash("0xabcd"), Algorithm: 1, PolicyVersion: 0x01020304, Exists: true}
	setMinervaControlRecord(statedb, account, want)
	if got := ReadMinervaAccountControl(statedb, account); got != want {
		t.Fatalf("round trip mismatch: got %+v want %+v", got, want)
	}
	// Known-answer for the Solidity layout: policyVersion 0x01020304, algorithm 1, exists true
	// packs to 0x...01 01020304 01 (exists at byte 26, version bytes 27..30, algorithm byte 31).
	_, packed := PackMinervaAccountControl(want)
	if packed != common.HexToHash("0x0000000000000000000000000000000000000000000000000000010102030401") {
		t.Fatalf("unexpected packed word %s", packed)
	}
	if MinervaAccountControlSlot(account) != crypto.Keccak256Hash(common.LeftPadBytes(account.Bytes(), 32), make([]byte, 32)) {
		t.Fatal("slot derivation must be keccak256(abi.encode(account, 0))")
	}
}

func setMinervaDeviceKey(statedb *state.StateDB, account common.Address, commitment common.Hash, rec MinervaDeviceKey) {
	statedb.SetState(types.MinervaSystemAccountControlRegistry, MinervaDeviceKeySlot(account, commitment), PackMinervaDeviceKey(rec))
}

// minervaSignedCall signs a native transaction with an explicit destination,
// value and calldata (to == nil is a contract creation).
func minervaSignedCall(t *testing.T, signer types.Signer, key minervaTestKey, account common.Address, salt common.Hash, policyVersion uint32, to *common.Address, value *big.Int, data []byte) *types.Transaction {
	t.Helper()
	qtx := &types.MinervaPQTx{
		ChainID:       big.NewInt(77137),
		Nonce:         0,
		GasTipCap:     big.NewInt(1),
		GasFeeCap:     big.NewInt(1),
		Gas:           100_000,
		Account:       account,
		FactorySalt:   salt,
		To:            to,
		Value:         value,
		Data:          data,
		PQAlgorithm:   types.MinervaPQAlgorithmMLDSA65,
		PQPublicKey:   key.pk.Bytes(),
		PolicyVersion: policyVersion,
	}
	hash := signer.Hash(types.NewTx(qtx))
	sig := make([]byte, circlmldsa65.SignatureSize)
	if err := circlmldsa65.SignTo(key.sk, hash.Bytes(), []byte(types.MinervaPQTxContext), false, sig); err != nil {
		t.Fatalf("SignTo: %v", err)
	}
	qtx.PQSignature = sig
	return types.NewTx(qtx)
}

// An enrolled device key may sign at the account's current policy version, but
// only a zero-value call to the account itself (so the account contract applies
// its scope); revoked and unknown keys are refused. The control key is unaffected.
func TestMinervaDeviceKeyNativePath(t *testing.T) {
	control, device := newMinervaTestKey(t), newMinervaTestKey(t)
	salt := common.HexToHash("0x42")
	account := types.MinervaPQAccountAddress(control.pk.Bytes(), salt)
	signer := types.NewEIP1559Signer(big.NewInt(77137))
	deviceCommitment := crypto.Keccak256Hash(device.pk.Bytes())
	other := common.HexToAddress("0x000000000000000000000000000000000000dEaD")
	selfCall := []byte{0xde, 0xad, 0xbe, 0xef}

	statedb, _ := state.New(common.Hash{}, state.NewDatabase(rawdb.NewMemoryDatabase()), nil)
	statedb.SetCode(account, []byte{0x60, 0x00})
	statedb.SetBalance(account, uint256.NewInt(1_000_000_000))
	setMinervaControlRecord(statedb, account, MinervaAccountControl{
		Commitment:    crypto.Keccak256Hash(control.pk.Bytes()),
		Algorithm:     types.MinervaPQAlgorithmMLDSA65,
		PolicyVersion: 3,
		Exists:        true,
	})

	// Not enrolled: the key is simply not a key of this account.
	if err := minervaPreCheck(t, statedb, minervaSignedCall(t, signer, device, account, salt, 3, &account, common.Big0, selfCall), true); !errors.Is(err, ErrMinervaStaleControlKey) {
		t.Fatalf("unknown key should be stale, got %v", err)
	}

	setMinervaDeviceKey(statedb, account, deviceCommitment, MinervaDeviceKey{Algorithm: types.MinervaPQAlgorithmMLDSA65, EnrolledVersion: 3, Active: true, Exists: true})

	// Zero-value self-call at the account's policy version: accepted.
	if err := minervaPreCheck(t, statedb, minervaSignedCall(t, signer, device, account, salt, 3, &account, common.Big0, selfCall), true); err != nil {
		t.Fatalf("active device key self-call should pass: %v", err)
	}
	// Anything that bypasses the account contract is refused: value transfer,
	// call to another contract, self-call with value, contract creation.
	for name, tx := range map[string]*types.Transaction{
		"value transfer":       minervaSignedCall(t, signer, device, account, salt, 3, &other, big.NewInt(1), nil),
		"call elsewhere":       minervaSignedCall(t, signer, device, account, salt, 3, &other, common.Big0, selfCall),
		"self-call with value": minervaSignedCall(t, signer, device, account, salt, 3, &account, big.NewInt(1), selfCall),
		"contract creation":    minervaSignedCall(t, signer, device, account, salt, 3, nil, common.Big0, selfCall),
	} {
		if err := minervaPreCheck(t, statedb, tx, true); !errors.Is(err, ErrMinervaDeviceKeyScope) {
			t.Fatalf("%s by a device key should fail with ErrMinervaDeviceKeyScope, got %v", name, err)
		}
	}
	// Wrong policy version: refused (pending device transactions lapse on every policy change).
	if err := minervaPreCheck(t, statedb, minervaSignedCall(t, signer, device, account, salt, 2, &account, common.Big0, selfCall), true); !errors.Is(err, ErrMinervaPolicyVersion) {
		t.Fatalf("stale policy version should fail: %v", err)
	}
	// Algorithm mismatch between record and transaction: refused.
	setMinervaDeviceKey(statedb, account, deviceCommitment, MinervaDeviceKey{Algorithm: 2, EnrolledVersion: 3, Active: true, Exists: true})
	if err := minervaPreCheck(t, statedb, minervaSignedCall(t, signer, device, account, salt, 3, &account, common.Big0, selfCall), true); !errors.Is(err, ErrMinervaControlAlgorithm) {
		t.Fatalf("algorithm mismatch should fail: %v", err)
	}
	// Revoked: refused with a distinct error.
	setMinervaDeviceKey(statedb, account, deviceCommitment, MinervaDeviceKey{Algorithm: types.MinervaPQAlgorithmMLDSA65, EnrolledVersion: 4, Active: false, Exists: true})
	if err := minervaPreCheck(t, statedb, minervaSignedCall(t, signer, device, account, salt, 3, &account, common.Big0, selfCall), true); !errors.Is(err, ErrMinervaDeviceKeyRevoked) {
		t.Fatalf("revoked device key should fail: %v", err)
	}
	// The control key keeps the unrestricted native path.
	if err := minervaPreCheck(t, statedb, minervaSignedCall(t, signer, control, account, salt, 3, &other, big.NewInt(1), nil), true); err != nil {
		t.Fatalf("control key value transfer should pass: %v", err)
	}
	// Without the activation a device key cannot sign at all (policy version 0 would
	// have to pass the CREATE2 binding, which only the control key satisfies).
	if _, err := TransactionToMessage(minervaSignedCall(t, signer, device, account, salt, 0, &account, common.Big0, selfCall), signer, big.NewInt(0)); !errors.Is(err, types.ErrInvalidMinervaPQAuth) {
		t.Fatalf("device key at policy version 0 must fail the CREATE2 binding: %v", err)
	}
}

func TestMinervaDeviceKeyStorageLayoutRoundTrip(t *testing.T) {
	statedb, _ := state.New(common.Hash{}, state.NewDatabase(rawdb.NewMemoryDatabase()), nil)
	account := common.HexToAddress("0x1234567890123456789012345678901234567890")
	commitment := common.HexToHash("0xbeef")
	want := MinervaDeviceKey{Algorithm: 1, EnrolledVersion: 5, Active: true, Exists: true}
	setMinervaDeviceKey(statedb, account, commitment, want)
	if got := ReadMinervaDeviceKey(statedb, account, commitment); got != want {
		t.Fatalf("round trip mismatch: got %+v want %+v", got, want)
	}
	// Pinned against AccountControlRegistry.t.sol testDeviceKeyStorageLayoutMatchesNodeReader.
	if packed := PackMinervaDeviceKey(want); packed != common.HexToHash("0x01010000000501") {
		t.Fatalf("packed word %s, want 0x01010000000501", packed.Hex())
	}
	outer := crypto.Keccak256Hash(append(common.LeftPadBytes(account.Bytes(), 32), common.LeftPadBytes([]byte{1}, 32)...))
	wantSlot := crypto.Keccak256Hash(append(commitment.Bytes(), outer.Bytes()...))
	if got := MinervaDeviceKeySlot(account, commitment); got != wantSlot {
		t.Fatalf("slot %s, want %s", got.Hex(), wantSlot.Hex())
	}
	if got := ReadMinervaDeviceKey(statedb, account, common.HexToHash("0xcafe")); got.Exists {
		t.Fatalf("unknown commitment must not exist: %+v", got)
	}
}

