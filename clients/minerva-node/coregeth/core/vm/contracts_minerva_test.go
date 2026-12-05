package vm

import (
	"bytes"
	"crypto/rand"
	"encoding/binary"
	"math/big"
	"testing"

	"github.com/cloudflare/circl/sign/mldsa/mldsa65"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/crypto/hashladder"
	"github.com/ethereum/go-ethereum/params/types/coregeth"
)

func TestMinervaMLDSA65PrecompileValidAndInvalid(t *testing.T) {
	pk, sk, err := mldsa65.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}

	message := []byte("minerva executePQ")
	context := []byte("MINERVA_ACCOUNT_V1")
	signature := make([]byte, mldsa65.SignatureSize)
	if err := mldsa65.SignTo(sk, message, context, false, signature); err != nil {
		t.Fatalf("SignTo: %v", err)
	}

	precompile := &mrvMLDSA65Verify{}
	out, err := precompile.Run(encodeMrvFourBytesArgs(pk.Bytes(), message, context, signature))
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	if !bytes.Equal(out, encodeMrvBool(true)) {
		t.Fatalf("expected valid signature, got %x", out)
	}

	signature[0] ^= 0x01
	out, err = precompile.Run(encodeMrvFourBytesArgs(pk.Bytes(), message, context, signature))
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	if !bytes.Equal(out, encodeMrvBool(false)) {
		t.Fatalf("expected invalid signature, got %x", out)
	}
}

func TestMinervaPrecompileActivatesByForkBlock(t *testing.T) {
	genesisActive := &coregeth.CoreGethChainConfig{ChainID: big.NewInt(MinervaDevnetChainID), MinervaMLDSA65PrecompileFBlock: big.NewInt(0)}
	laterActive := &coregeth.CoreGethChainConfig{ChainID: big.NewInt(MinervaTestnetChainID), MinervaMLDSA65PrecompileFBlock: big.NewInt(10)}
	neverActive := &coregeth.CoreGethChainConfig{ChainID: big.NewInt(MinervaMainnetChainID)}
	minervaChainIDOnly := &coregeth.CoreGethChainConfig{ChainID: big.NewInt(MinervaDevnetChainID)}

	if PrecompiledContractsForConfig(genesisActive, big.NewInt(0), nil)[MinervaMLDSA65PrecompileAddress] == nil {
		t.Fatal("expected precompile active at genesis")
	}
	if PrecompiledContractsForConfig(laterActive, big.NewInt(9), nil)[MinervaMLDSA65PrecompileAddress] != nil {
		t.Fatal("did not expect precompile before its fork block")
	}
	if PrecompiledContractsForConfig(laterActive, big.NewInt(10), nil)[MinervaMLDSA65PrecompileAddress] == nil {
		t.Fatal("expected precompile at its fork block")
	}
	if PrecompiledContractsForConfig(neverActive, big.NewInt(1_000_000), nil)[MinervaMLDSA65PrecompileAddress] != nil {
		t.Fatal("did not expect precompile without a fork block")
	}
	if PrecompiledContractsForConfig(minervaChainIDOnly, big.NewInt(0), nil)[MinervaMLDSA65PrecompileAddress] != nil {
		t.Fatal("chain ID alone must not activate the precompile")
	}
	if PrecompiledContractsForConfig(genesisActive, big.NewInt(0), nil)[common.HexToAddress("0x0000000000000000000000000000000000000100")] != nil {
		t.Fatal("0x100 must stay free for RIP-7212 / EIP-7951")
	}
}

func TestMinervaMLDSA65PrecompileMalformedInputReturnsFalse(t *testing.T) {
	precompile := &mrvMLDSA65Verify{}
	out, err := precompile.Run([]byte("bad"))
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	if !bytes.Equal(out, encodeMrvBool(false)) {
		t.Fatalf("expected false for malformed input, got %x", out)
	}
}

func encodeMrvFourBytesArgs(args ...[]byte) []byte {
	head := make([]byte, mrvABIWordSize*len(args))
	tail := make([]byte, 0)
	for i, arg := range args {
		writeMrvUint256(head[i*mrvABIWordSize:(i+1)*mrvABIWordSize], mrvABIWordSize*len(args)+len(tail))
		tail = append(tail, encodeMrvBytes(arg)...)
	}
	return append(head, tail...)
}

func encodeMrvBytes(value []byte) []byte {
	paddedLen := ((len(value) + mrvABIWordSize - 1) / mrvABIWordSize) * mrvABIWordSize
	out := make([]byte, mrvABIWordSize+paddedLen)
	writeMrvUint256(out[:mrvABIWordSize], len(value))
	copy(out[mrvABIWordSize:], value)
	return out
}

func writeMrvUint256(word []byte, value int) {
	binary.BigEndian.PutUint64(word[24:], uint64(value))
}

func TestMinervaHashLadderPrecompile(t *testing.T) {
	seed := crypto.Keccak256([]byte("mhl1 precompile test"))
	pk, err := hashladder.GenerateKey(seed)
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	message, context := []byte("hello minerva"), []byte("MINERVA_TEST")
	sig, err := hashladder.Sign(seed, 300, message, context)
	if err != nil {
		t.Fatalf("Sign: %v", err)
	}
	p := &mrvHashLadderVerify{}
	if got := p.RequiredGas(nil); got != MinervaHashLadderVerifyGas {
		t.Fatalf("gas %d", got)
	}
	accountKey := append(append([]byte{}, pk...), 0, 0, 0, 0, 0, 0, 0, 9)
	for name, key := range map[string][]byte{"64-byte key": pk, "72-byte account key": accountKey} {
		out, err := p.Run(encodeMrvFourBytesArgs(key, message, context, sig))
		if err != nil || !bytes.Equal(out, encodeMrvBool(true)) {
			t.Fatalf("%s: valid signature rejected: %x %v", name, out, err)
		}
	}
	tampered := append([]byte{}, sig...)
	tampered[100] ^= 1
	if out, _ := p.Run(encodeMrvFourBytesArgs(pk, message, context, tampered)); !bytes.Equal(out, encodeMrvBool(false)) {
		t.Fatal("tampered signature accepted")
	}
	if out, _ := p.Run([]byte{1, 2, 3}); !bytes.Equal(out, encodeMrvBool(false)) {
		t.Fatal("malformed input did not return false")
	}
	if out, _ := p.Run(encodeMrvFourBytesArgs(pk[:63], message, context, sig)); !bytes.Equal(out, encodeMrvBool(false)) {
		t.Fatal("short key did not return false")
	}
}
