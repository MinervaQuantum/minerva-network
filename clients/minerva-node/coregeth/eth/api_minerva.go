// Copyright 2026 The Minerva Authors
// This file is part of the Minerva Network CoreGeth fork.

package eth

import (
	"context"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/internal/ethapi"
)

// MinervaNodeAPI serves the node-level half of the `minerva` namespace: mining and network
// security status. It lives beside ethapi.MinervaTransactionAPI (same namespace, merged by the
// RPC registry) because it needs the miner and the p2p server, which the API backend does not
// expose.
type MinervaNodeAPI struct {
	e *Ethereum
}

// NewMinervaNodeAPI creates the node-level Minerva RPC service.
func NewMinervaNodeAPI(e *Ethereum) *MinervaNodeAPI {
	return &MinervaNodeAPI{e: e}
}

// Blocks averaged for the observed block time in minerva_getMiningStatus.
const minervaBlockTimeSample = 100

// MiningStatusResult is the result of minerva_getMiningStatus.
type MiningStatusResult struct {
	ChainID        hexutil.Uint64 `json:"chainId"`
	NetworkID      hexutil.Uint64 `json:"networkId"`
	BlockNumber    hexutil.Uint64 `json:"blockNumber"`
	BlockTimestamp hexutil.Uint64 `json:"blockTimestamp"`
	Difficulty     *hexutil.Big   `json:"difficulty"`
	Mining         bool           `json:"mining"`
	Hashrate       hexutil.Uint64 `json:"hashrate"`
	PeerCount      hexutil.Uint   `json:"peerCount"`
	Syncing        bool           `json:"syncing"`
	// Observed mean block interval over the last SampleBlocks blocks, seconds.
	AverageBlockTimeSeconds float64        `json:"averageBlockTimeSeconds"`
	SampleBlocks            hexutil.Uint64 `json:"sampleBlocks"`
}

// NetworkSecurityStatusResult is the result of minerva_getNetworkSecurityStatus: the
// post-quantum posture of the chain this node follows, stated from chain config and head state.
type NetworkSecurityStatusResult struct {
	ChainID       hexutil.Uint64 `json:"chainId"`
	NetworkID     hexutil.Uint64 `json:"networkId"`
	GenesisHash   common.Hash    `json:"genesisHash"`
	HeadNumber    hexutil.Uint64 `json:"headNumber"`
	HeadTimestamp hexutil.Uint64 `json:"headTimestamp"`
	// PQRequired: the native-only rule applies to the next block, so only MinervaPQTxV1
	// transactions are valid and no ECDSA key can move funds.
	PQRequired             bool                       `json:"pqRequired"`
	ECDSAControl           bool                       `json:"ecdsaControl"`
	AccountControlEnforced bool                       `json:"accountControlEnforced"`
	DefaultAccountModel    string                     `json:"defaultAccountModel"`
	DefaultSecurityMode    string                     `json:"defaultSecurityMode"`
	ExactClaim             string                     `json:"exactClaim"`
	CompatibilityBoundary  string                     `json:"compatibilityBoundary"`
	Precompile             PrecompileInfo             `json:"precompile"`
	Forks                  map[string]*hexutil.Uint64 `json:"forks"`
	ActiveAtNext           map[string]bool            `json:"activeAtNext"`
	SystemContracts        map[string]common.Address  `json:"systemContracts"`
	Mining                 MiningSummary              `json:"mining"`
}

// PrecompileInfo names the signature-verification precompile.
type PrecompileInfo struct {
	Name      string         `json:"name"`
	Address   common.Address `json:"address"`
	Primitive string         `json:"primitive"`
}

// MiningSummary is the mining slice of the network security status.
type MiningSummary struct {
	BlockNumber hexutil.Uint64 `json:"blockNumber"`
	Mining      bool           `json:"mining"`
	Hashrate    hexutil.Uint64 `json:"hashrate"`
	PeerCount   hexutil.Uint   `json:"peerCount"`
}

func (api *MinervaNodeAPI) peerCount() hexutil.Uint {
	if api.e.p2pServer == nil {
		return 0
	}
	return hexutil.Uint(api.e.p2pServer.PeerCount())
}

func (api *MinervaNodeAPI) syncing() bool {
	progress := api.e.APIBackend.SyncProgress()
	return progress.CurrentBlock < progress.HighestBlock
}

// GetMiningStatus returns the head, difficulty, miner and peer state of this node, plus the
// observed block interval, in one call.
func (api *MinervaNodeAPI) GetMiningStatus() *MiningStatusResult {
	chain := api.e.blockchain
	head := chain.CurrentHeader()
	config := chain.Config()

	sample := uint64(minervaBlockTimeSample)
	if head.Number.Uint64() < sample {
		sample = head.Number.Uint64()
	}
	var average float64
	if sample > 0 {
		if older := chain.GetHeaderByNumber(head.Number.Uint64() - sample); older != nil && head.Time > older.Time {
			average = float64(head.Time-older.Time) / float64(sample)
		}
	}
	return &MiningStatusResult{
		ChainID:                 hexutil.Uint64(config.GetChainID().Uint64()),
		NetworkID:               hexutil.Uint64(api.e.networkID),
		BlockNumber:             hexutil.Uint64(head.Number.Uint64()),
		BlockTimestamp:          hexutil.Uint64(head.Time),
		Difficulty:              (*hexutil.Big)(head.Difficulty),
		Mining:                  api.e.IsMining(),
		Hashrate:                hexutil.Uint64(api.e.Miner().Hashrate()),
		PeerCount:               api.peerCount(),
		Syncing:                 api.syncing(),
		AverageBlockTimeSeconds: average,
		SampleBlocks:            hexutil.Uint64(sample),
	}
}

// GetDifficulty returns the difficulty of the current head.
func (api *MinervaNodeAPI) GetDifficulty() *hexutil.Big {
	return (*hexutil.Big)(api.e.blockchain.CurrentHeader().Difficulty)
}

// GetHashrate returns this node's proof-of-work hashrate (0 when it is not mining).
func (api *MinervaNodeAPI) GetHashrate() hexutil.Uint64 {
	return hexutil.Uint64(api.e.Miner().Hashrate())
}

// GetNetworkSecurityStatus states the chain's post-quantum posture: which Minerva rules apply
// to the next block, the precompile and system contracts behind them, and the mining state.
func (api *MinervaNodeAPI) GetNetworkSecurityStatus(ctx context.Context) (*NetworkSecurityStatusResult, error) {
	info, err := ethapi.NewMinervaTransactionAPI(api.e.APIBackend).NetworkInfo(ctx)
	if err != nil {
		return nil, err
	}
	pqRequired := info.ActiveAtNext["minervaNativeOnly"]
	defaultMode := "PQ Native"
	claim := "Breaking ECDSA/secp256k1 alone cannot move funds from a Minerva account or control protocol accounts: every transaction carries an ML-DSA-65 signature checked against the account's control record."
	if !pqRequired {
		defaultMode = "PQ Native (native-only rule not yet active)"
		claim = "Minerva accounts authorise with ML-DSA-65, but the native-only rule is not active at the next block, so legacy ECDSA transaction types are still accepted on this chain."
	}
	return &NetworkSecurityStatusResult{
		ChainID:                info.ChainID,
		NetworkID:              info.NetworkID,
		GenesisHash:            info.GenesisHash,
		HeadNumber:             info.HeadNumber,
		HeadTimestamp:          info.HeadTimestamp,
		PQRequired:             pqRequired,
		ECDSAControl:           !pqRequired,
		AccountControlEnforced: info.ActiveAtNext["minervaAccountControl"],
		DefaultAccountModel:    "MinervaAccount",
		DefaultSecurityMode:    defaultMode,
		ExactClaim:             claim,
		CompatibilityBoundary:  "After minervaNativeOnly, a block holding any non-Minerva transaction type is invalid on every node; system contracts are installed at genesis and wallets submit MinervaPQTxV1 through minerva_sendRawPQTransaction.",
		Precompile: PrecompileInfo{
			Name:      "MRV_ML_DSA_65_VERIFY",
			Address:   vm.MinervaMLDSA65PrecompileAddress,
			Primitive: "ML-DSA-65",
		},
		Forks:           info.Forks,
		ActiveAtNext:    info.ActiveAtNext,
		SystemContracts: info.SystemContracts,
		Mining: MiningSummary{
			BlockNumber: info.HeadNumber,
			Mining:      api.e.IsMining(),
			Hashrate:    hexutil.Uint64(api.e.Miner().Hashrate()),
			PeerCount:   api.peerCount(),
		},
	}, nil
}
