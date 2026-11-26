// Copyright 2016 The go-ethereum Authors
// This file is part of the go-ethereum library.
//
// The go-ethereum library is free software: you can redistribute it and/or modify
// it under the terms of the GNU Lesser General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// The go-ethereum library is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU Lesser General Public License for more details.
//
// You should have received a copy of the GNU Lesser General Public License
// along with the go-ethereum library. If not, see <http://www.gnu.org/licenses/>.

package types

import (
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"testing"

	circlmldsa65 "github.com/cloudflare/circl/sign/mldsa/mldsa65"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params/vars"
	"github.com/ethereum/go-ethereum/rlp"
)

func TestEIP155Signing(t *testing.T) {
	key, _ := crypto.GenerateKey()
	addr := crypto.PubkeyToAddress(key.PublicKey)

	signer := NewEIP155Signer(big.NewInt(18))
	tx, err := SignTx(NewTransaction(0, addr, new(big.Int), 0, new(big.Int), nil), signer, key)
	if err != nil {
		t.Fatal(err)
	}

	from, err := Sender(signer, tx)
	if err != nil {
		t.Fatal(err)
	}
	if from != addr {
		t.Errorf("expected from and address to be equal. Got %x want %x", from, addr)
	}
}

func TestEIP155ChainId(t *testing.T) {
	key, _ := crypto.GenerateKey()
	addr := crypto.PubkeyToAddress(key.PublicKey)

	signer := NewEIP155Signer(big.NewInt(18))
	tx, err := SignTx(NewTransaction(0, addr, new(big.Int), 0, new(big.Int), nil), signer, key)
	if err != nil {
		t.Fatal(err)
	}
	if !tx.Protected() {
		t.Fatal("expected tx to be protected")
	}

	if tx.ChainId().Cmp(signer.chainId) != 0 {
		t.Error("expected chainId to be", signer.chainId, "got", tx.ChainId())
	}

	tx = NewTransaction(0, addr, new(big.Int), 0, new(big.Int), nil)
	tx, err = SignTx(tx, HomesteadSigner{}, key)
	if err != nil {
		t.Fatal(err)
	}

	if tx.Protected() {
		t.Error("didn't expect tx to be protected")
	}

	if tx.ChainId().Sign() != 0 {
		t.Error("expected chain id to be 0 got", tx.ChainId())
	}
}

func TestEIP155SigningVitalik(t *testing.T) {
	// Test vectors come from http://vitalik.ca/files/eip155_testvec.txt
	for i, test := range []struct {
		txRlp, addr string
	}{
		{"f864808504a817c800825208943535353535353535353535353535353535353535808025a0044852b2a670ade5407e78fb2863c51de9fcb96542a07186fe3aeda6bb8a116da0044852b2a670ade5407e78fb2863c51de9fcb96542a07186fe3aeda6bb8a116d", "0xf0f6f18bca1b28cd68e4357452947e021241e9ce"},
		{"f864018504a817c80182a410943535353535353535353535353535353535353535018025a0489efdaa54c0f20c7adf612882df0950f5a951637e0307cdcb4c672f298b8bcaa0489efdaa54c0f20c7adf612882df0950f5a951637e0307cdcb4c672f298b8bc6", "0x23ef145a395ea3fa3deb533b8a9e1b4c6c25d112"},
		{"f864028504a817c80282f618943535353535353535353535353535353535353535088025a02d7c5bef027816a800da1736444fb58a807ef4c9603b7848673f7e3a68eb14a5a02d7c5bef027816a800da1736444fb58a807ef4c9603b7848673f7e3a68eb14a5", "0x2e485e0c23b4c3c542628a5f672eeab0ad4888be"},
		{"f865038504a817c803830148209435353535353535353535353535353535353535351b8025a02a80e1ef1d7842f27f2e6be0972bb708b9a135c38860dbe73c27c3486c34f4e0a02a80e1ef1d7842f27f2e6be0972bb708b9a135c38860dbe73c27c3486c34f4de", "0x82a88539669a3fd524d669e858935de5e5410cf0"},
		{"f865048504a817c80483019a28943535353535353535353535353535353535353535408025a013600b294191fc92924bb3ce4b969c1e7e2bab8f4c93c3fc6d0a51733df3c063a013600b294191fc92924bb3ce4b969c1e7e2bab8f4c93c3fc6d0a51733df3c060", "0xf9358f2538fd5ccfeb848b64a96b743fcc930554"},
		{"f865058504a817c8058301ec309435353535353535353535353535353535353535357d8025a04eebf77a833b30520287ddd9478ff51abbdffa30aa90a8d655dba0e8a79ce0c1a04eebf77a833b30520287ddd9478ff51abbdffa30aa90a8d655dba0e8a79ce0c1", "0xa8f7aba377317440bc5b26198a363ad22af1f3a4"},
		{"f866068504a817c80683023e3894353535353535353535353535353535353535353581d88025a06455bf8ea6e7463a1046a0b52804526e119b4bf5136279614e0b1e8e296a4e2fa06455bf8ea6e7463a1046a0b52804526e119b4bf5136279614e0b1e8e296a4e2d", "0xf1f571dc362a0e5b2696b8e775f8491d3e50de35"},
		{"f867078504a817c807830290409435353535353535353535353535353535353535358201578025a052f1a9b320cab38e5da8a8f97989383aab0a49165fc91c737310e4f7e9821021a052f1a9b320cab38e5da8a8f97989383aab0a49165fc91c737310e4f7e9821021", "0xd37922162ab7cea97c97a87551ed02c9a38b7332"},
		{"f867088504a817c8088302e2489435353535353535353535353535353535353535358202008025a064b1702d9298fee62dfeccc57d322a463ad55ca201256d01f62b45b2e1c21c12a064b1702d9298fee62dfeccc57d322a463ad55ca201256d01f62b45b2e1c21c10", "0x9bddad43f934d313c2b79ca28a432dd2b7281029"},
		{"f867098504a817c809830334509435353535353535353535353535353535353535358202d98025a052f8f61201b2b11a78d6e866abc9c3db2ae8631fa656bfe5cb53668255367afba052f8f61201b2b11a78d6e866abc9c3db2ae8631fa656bfe5cb53668255367afb", "0x3c24d7329e92f84f08556ceb6df1cdb0104ca49f"},
	} {
		signer := NewEIP155Signer(big.NewInt(1))

		var tx *Transaction
		err := rlp.DecodeBytes(common.Hex2Bytes(test.txRlp), &tx)
		if err != nil {
			t.Errorf("%d: %v", i, err)
			continue
		}

		from, err := Sender(signer, tx)
		if err != nil {
			t.Errorf("%d: %v", i, err)
			continue
		}

		addr := common.HexToAddress(test.addr)
		if from != addr {
			t.Errorf("%d: expected %x got %x", i, addr, from)
		}
	}
}

func TestChainId(t *testing.T) {
	key, _ := defaultTestKey()

	tx := NewTransaction(0, common.Address{}, new(big.Int), 0, new(big.Int), nil)

	var err error
	tx, err = SignTx(tx, NewEIP155Signer(big.NewInt(1)), key)
	if err != nil {
		t.Fatal(err)
	}

	_, err = Sender(NewEIP155Signer(big.NewInt(2)), tx)
	if !errors.Is(err, ErrInvalidChainId) {
		t.Error("expected error:", ErrInvalidChainId, err)
	}

	_, err = Sender(NewEIP155Signer(big.NewInt(1)), tx)
	if err != nil {
		t.Error("expected no error")
	}
}

type nilSigner struct {
	v, r, s *big.Int
	Signer
}

func (ns *nilSigner) SignatureValues(tx *Transaction, sig []byte) (r, s, v *big.Int, err error) {
	return ns.v, ns.r, ns.s, nil
}

// TestNilSigner ensures a faulty Signer implementation does not result in nil signature values or panics.
func TestNilSigner(t *testing.T) {
	key, _ := crypto.GenerateKey()
	innerSigner := LatestSignerForChainID(big.NewInt(1))
	for i, signer := range []Signer{
		&nilSigner{v: nil, r: nil, s: nil, Signer: innerSigner},
		&nilSigner{v: big.NewInt(1), r: big.NewInt(1), s: nil, Signer: innerSigner},
		&nilSigner{v: big.NewInt(1), r: nil, s: big.NewInt(1), Signer: innerSigner},
		&nilSigner{v: nil, r: big.NewInt(1), s: big.NewInt(1), Signer: innerSigner},
	} {
		t.Run(fmt.Sprintf("signer_%d", i), func(t *testing.T) {
			t.Run("legacy", func(t *testing.T) {
				legacyTx := createTestLegacyTxInner()
				_, err := SignNewTx(key, signer, legacyTx)
				if !errors.Is(err, ErrInvalidSig) {
					t.Fatal("expected signature values error, no nil result or panic")
				}
			})
			// test Blob tx specifically, since the signature value types changed
			t.Run("blobtx", func(t *testing.T) {
				blobtx := createEmptyBlobTxInner(false)
				_, err := SignNewTx(key, signer, blobtx)
				if !errors.Is(err, ErrInvalidSig) {
					t.Fatal("expected signature values error, no nil result or panic")
				}
			})
		})
	}
}

func TestMinervaPQTxSenderAndCoding(t *testing.T) {
	signer := NewEIP1559Signer(big.NewInt(77137))
	tx, account := signedMinervaPQTx(t, signer, false)

	from, err := Sender(signer, tx)
	if err != nil {
		t.Fatalf("Sender: %v", err)
	}
	if from != account {
		t.Fatalf("wrong sender: got %s want %s", from, account)
	}

	signingHash, ok := tx.MinervaPQSigningHash()
	if !ok {
		t.Fatal("expected Minerva PQ signing hash")
	}
	if signingHash != signer.Hash(tx) {
		t.Fatalf("signing hash mismatch: got %s want %s", signingHash, signer.Hash(tx))
	}

	binary, err := tx.MarshalBinary()
	if err != nil {
		t.Fatalf("MarshalBinary: %v", err)
	}
	var binaryDecoded Transaction
	if err := binaryDecoded.UnmarshalBinary(binary); err != nil {
		t.Fatalf("UnmarshalBinary: %v", err)
	}
	from, err = Sender(signer, &binaryDecoded)
	if err != nil {
		t.Fatalf("Sender decoded binary: %v", err)
	}
	if from != account {
		t.Fatalf("wrong decoded binary sender: got %s want %s", from, account)
	}

	encoded, err := rlp.EncodeToBytes(tx)
	if err != nil {
		t.Fatalf("rlp encode: %v", err)
	}
	var rlpDecoded Transaction
	if err := rlp.DecodeBytes(encoded, &rlpDecoded); err != nil {
		t.Fatalf("rlp decode: %v", err)
	}
	from, err = Sender(signer, &rlpDecoded)
	if err != nil {
		t.Fatalf("Sender decoded rlp: %v", err)
	}
	if from != account {
		t.Fatalf("wrong decoded rlp sender: got %s want %s", from, account)
	}
}

func TestMinervaPQTxRejectsInvalidAuthorization(t *testing.T) {
	signer := NewEIP1559Signer(big.NewInt(77137))
	tx, _ := signedMinervaPQTx(t, signer, true)

	_, err := Sender(signer, tx)
	if !errors.Is(err, ErrInvalidMinervaPQAuth) {
		t.Fatalf("expected ErrInvalidMinervaPQAuth, got %v", err)
	}
}

func TestMinervaPQTxRejectsWrongChain(t *testing.T) {
	tx, _ := signedMinervaPQTx(t, NewEIP1559Signer(big.NewInt(77137)), false)

	_, err := Sender(NewEIP1559Signer(big.NewInt(77138)), tx)
	if !errors.Is(err, ErrInvalidChainId) {
		t.Fatalf("expected ErrInvalidChainId, got %v", err)
	}
}

func TestMinervaPQTxCannotUseECDSASigner(t *testing.T) {
	key, err := crypto.GenerateKey()
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	signer := NewEIP1559Signer(big.NewInt(77137))
	unsigned, _ := unsignedMinervaPQTx(t)

	_, err = SignTx(unsigned, signer, key)
	if !errors.Is(err, ErrTxTypeNotSupported) {
		t.Fatalf("expected ErrTxTypeNotSupported, got %v", err)
	}
}

func TestMinervaPQTxRejectsMismatchedAccountBinding(t *testing.T) {
	signer := NewEIP1559Signer(big.NewInt(77137))
	tx, _ := signedMinervaPQTx(t, signer, false)
	qtx := tx.inner.(*MinervaPQTx).copy().(*MinervaPQTx)
	qtx.Account = common.HexToAddress("0x1234567890123456789012345678901234567890")

	hash := signer.Hash(NewTx(qtx))
	_, sk := testMinervaPQKey(t)
	signature := make([]byte, circlmldsa65.SignatureSize)
	if err := circlmldsa65.SignTo(sk, hash.Bytes(), []byte(MinervaPQTxDefaultContext), false, signature); err != nil {
		t.Fatalf("SignTo: %v", err)
	}
	qtx.PQSignature = signature

	_, err := Sender(signer, NewTx(qtx))
	if !errors.Is(err, ErrInvalidMinervaPQAuth) {
		t.Fatalf("expected ErrInvalidMinervaPQAuth, got %v", err)
	}
}

func TestMinervaPQTxMatchesWalletEncoderFixture(t *testing.T) {
	signer := NewEIP1559Signer(big.NewInt(77137))
	target := common.HexToAddress("0x000000000000000000000000000000000000dEaD")
	precompile := common.HexToAddress("0x0000000000000000000000000000000000000100")

	pk, sk := testMinervaPQKey(t)
	account := MinervaPQAccountAddress(pk.Bytes(), common.HexToHash("0x42"))

	qtx := &MinervaPQTx{
		ChainID:     big.NewInt(77137),
		Nonce:       4,
		GasTipCap:   big.NewInt(1),
		GasFeeCap:   big.NewInt(10),
		Gas:         50_000,
		Account:     account,
		FactorySalt: common.HexToHash("0x42"),
		To:          &target,
		Value:       big.NewInt(123),
		Data:        []byte{0x01, 0x02, 0x03},
		AccessList: AccessList{
			{
				Address:     precompile,
				StorageKeys: []common.Hash{common.HexToHash("0x1")},
			},
		},
		PQPublicKey: pk.Bytes(),
		PQAlgorithm: MinervaPQAlgorithmMLDSA65,
	}

	unsigned := NewTx(qtx)
	signingHash := signer.Hash(unsigned)
	if signingHash != common.HexToHash("0x10b34874997b4d0669d38d20ecde26ef7063df790cb21afb1d223c7b3d2f54d5") {
		t.Fatalf("wallet signing hash fixture mismatch: got %s", signingHash)
	}

	signature := make([]byte, circlmldsa65.SignatureSize)
	if err := circlmldsa65.SignTo(sk, signingHash.Bytes(), []byte(MinervaPQTxDefaultContext), false, signature); err != nil {
		t.Fatalf("SignTo: %v", err)
	}
	qtx.PQSignature = signature
	tx := NewTx(qtx)

	from, err := Sender(signer, tx)
	if err != nil {
		t.Fatalf("Sender: %v", err)
	}
	if from != account {
		t.Fatalf("wrong sender: got %s want %s", from, account)
	}

	binary, err := tx.MarshalBinary()
	if err != nil {
		t.Fatalf("MarshalBinary: %v", err)
	}
	if len(binary) != 5421 {
		t.Fatalf("wallet raw transaction fixture length mismatch: got %d", len(binary))
	}
	if crypto.Keccak256Hash(binary) != common.HexToHash("0x8b8a635ee43a178cbd7ef9c81987ead488669e7a8b1a0e49bffcc0f918e5c2ee") {
		t.Fatalf("wallet raw transaction fixture hash mismatch: got %s", crypto.Keccak256Hash(binary))
	}
}

func signedMinervaPQTx(t *testing.T, signer Signer, tamper bool) (*Transaction, common.Address) {
	t.Helper()

	pk, sk, err := circlmldsa65.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	unsigned, account := unsignedMinervaPQTxWithPublicKey(t, pk.Bytes())
	qtx := unsigned.inner.(*MinervaPQTx).copy().(*MinervaPQTx)
	qtx.PQPublicKey = pk.Bytes()

	signingHash := NewTx(qtx)
	hash := signer.Hash(signingHash)
	signature := make([]byte, circlmldsa65.SignatureSize)
	if err := circlmldsa65.SignTo(sk, hash.Bytes(), []byte(MinervaPQTxDefaultContext), false, signature); err != nil {
		t.Fatalf("SignTo: %v", err)
	}
	if tamper {
		signature[0] ^= 0x01
	}
	qtx.PQSignature = signature
	return NewTx(qtx), account
}

func unsignedMinervaPQTx(t *testing.T) (*Transaction, common.Address) {
	t.Helper()

	pk, _ := testMinervaPQKey(t)
	return unsignedMinervaPQTxWithPublicKey(t, pk.Bytes())
}

func unsignedMinervaPQTxWithPublicKey(t *testing.T, publicKey []byte) (*Transaction, common.Address) {
	t.Helper()

	factorySalt := common.HexToHash("0x42")
	account := MinervaPQAccountAddress(publicKey, factorySalt)
	target := common.HexToAddress("0x000000000000000000000000000000000000dEaD")
	return NewTx(&MinervaPQTx{
		ChainID:     big.NewInt(77137),
		Nonce:       4,
		GasTipCap:   big.NewInt(1),
		GasFeeCap:   big.NewInt(10),
		Gas:         50_000,
		Account:     account,
		FactorySalt: factorySalt,
		To:          &target,
		Value:       big.NewInt(123),
		Data:        []byte{0x01, 0x02, 0x03},
		AccessList:  nil,
		PQAlgorithm: MinervaPQAlgorithmMLDSA65,
	}), account
}

func testMinervaPQKey(t *testing.T) (*circlmldsa65.PublicKey, *circlmldsa65.PrivateKey) {
	t.Helper()

	var seed [circlmldsa65.SeedSize]byte
	for i := range seed {
		seed[i] = 0x51
	}
	return circlmldsa65.NewKeyFromSeed(&seed)
}

func createTestLegacyTxInner() *LegacyTx {
	return &LegacyTx{
		Nonce:    uint64(0),
		To:       nil,
		Value:    big.NewInt(0),
		Gas:      vars.TxGas,
		GasPrice: big.NewInt(vars.GWei),
		Data:     nil,
	}
}

func TestMinervaPQTxSkipsCreate2BindingAfterRotation(t *testing.T) {
	signer := NewEIP1559Signer(big.NewInt(77137))
	pk, sk := testMinervaPQKey(t)
	original := common.HexToAddress("0x00000000000000000000000000000000000000A1") // not CREATE2(pk, salt)
	qtx := &MinervaPQTx{
		ChainID: big.NewInt(77137), Nonce: 0, GasTipCap: big.NewInt(1), GasFeeCap: big.NewInt(1), Gas: 21_000,
		Account: original, FactorySalt: common.HexToHash("0x42"), Value: big.NewInt(0),
		PQAlgorithm: MinervaPQAlgorithmMLDSA65, PQPublicKey: pk.Bytes(), PolicyVersion: 1,
	}
	hash := signer.Hash(NewTx(qtx))
	sig := make([]byte, circlmldsa65.SignatureSize)
	if err := circlmldsa65.SignTo(sk, hash.Bytes(), []byte(MinervaPQTxContext), false, sig); err != nil {
		t.Fatalf("SignTo: %v", err)
	}
	qtx.PQSignature = sig
	from, err := Sender(signer, NewTx(qtx))
	if err != nil || from != original {
		t.Fatalf("policy version 1 must carry the account through to the stateful check: from=%s err=%v", from, err)
	}
	qtx.PolicyVersion = 0
	hash = signer.Hash(NewTx(qtx))
	if err := circlmldsa65.SignTo(sk, hash.Bytes(), []byte(MinervaPQTxContext), false, sig); err != nil {
		t.Fatalf("SignTo: %v", err)
	}
	qtx.PQSignature = sig
	if _, err := Sender(signer, NewTx(qtx)); !errors.Is(err, ErrInvalidMinervaPQAuth) {
		t.Fatalf("policy version 0 must enforce the CREATE2 binding, got %v", err)
	}
}
