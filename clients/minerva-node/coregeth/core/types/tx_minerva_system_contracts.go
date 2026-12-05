package types

import (
	"encoding/binary"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/crypto"
)

var (
	minervaSystemSecurityModeRegistry     = common.HexToAddress(minervaSystemSecurityModeRegistryHex)
	minervaSystemAccountReadinessRegistry = common.HexToAddress(minervaSystemAccountReadinessRegistryHex)
	minervaSystemAccountFactory           = common.HexToAddress(minervaSystemAccountFactoryHex)
	minervaAccountCreationCode            = common.FromHex(minervaAccountCreationCodeHex)

	minervaHashLadderAccountCreationCode = common.FromHex(minervaHashLadderAccountCreationCodeHex)
	// MinervaHashLadderAccountFactoryRuntime is the code the minervaHashLadder fork
	// installs at MinervaSystemHashLadderAccountFactory.
	MinervaHashLadderAccountFactoryRuntime = common.FromHex(minervaHashLadderAccountFactoryRuntimeHex)
)

// MinervaSystemHashLadderAccountFactory is the hash-ladder account factory (0x…0206),
// installed by the minervaHashLadder fork.
var MinervaSystemHashLadderAccountFactory = common.HexToAddress(minervaHashLadderAccountFactoryHex)

func minervaAccountCreate2Address(publicKey []byte, factorySalt common.Hash) common.Address {
	return minervaCreate2Address(minervaSystemAccountFactory, minervaAccountCreationCode, publicKey, factorySalt)
}

// minervaCreate2Address is the CREATE2 address of an account deployed by factory with
// creationCode and constructor (bytes publicKey, securityModeRegistry, readinessRegistry).
func minervaCreate2Address(factory common.Address, creationCode []byte, publicKey []byte, factorySalt common.Hash) common.Address {
	initCode := minervaAccountInitCode(creationCode, publicKey)
	initCodeHash := crypto.Keccak256Hash(initCode)
	digest := crypto.Keccak256Hash(
		[]byte{0xff},
		factory.Bytes(),
		factorySalt.Bytes(),
		initCodeHash.Bytes(),
	)
	return common.BytesToAddress(digest[12:])
}

func minervaAccountInitCode(creationCode []byte, publicKey []byte) []byte {
	paddedPublicKeyLength := (len(publicKey) + 31) &^ 31
	constructorLength := 32*4 + paddedPublicKeyLength
	initCode := make([]byte, 0, len(creationCode)+constructorLength)
	initCode = append(initCode, creationCode...)

	args := make([]byte, constructorLength)
	minervaPutUint256Word(args[0:32], 32*3)
	copy(args[32+12:64], minervaSystemSecurityModeRegistry.Bytes())
	copy(args[64+12:96], minervaSystemAccountReadinessRegistry.Bytes())
	minervaPutUint256Word(args[96:128], uint64(len(publicKey)))
	copy(args[128:], publicKey)

	return append(initCode, args...)
}

func minervaPutUint256Word(dst []byte, value uint64) {
	binary.BigEndian.PutUint64(dst[24:32], value)
}

// MinervaSystemAccountControlRegistry is the AccountControlRegistry system
// contract. The node reads its storage directly during native transaction
// validation (core.ReadMinervaAccountControl).
var MinervaSystemAccountControlRegistry = common.HexToAddress("0x0000000000000000000000000000000000000204")

// MinervaSystemAccountFactory is the canonical account factory system contract.
// The EVM lets it deploy an account at an address that has already sent native
// transactions (see vm.EVM.create), so a counterfactual account can deploy
// itself at any time.
var MinervaSystemAccountFactory = common.HexToAddress(minervaSystemAccountFactoryHex)
