// Copyright 2026 The Minerva Authors
// This file is part of the Minerva Network CoreGeth fork.

package ethapi

import (
	"context"
	"math/big"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/rpc"
)

// Account-state views the wallet and SDK call next to minerva_getAccountControl. They
// answer three questions a wallet asks before it shows an address: is the Minerva account
// deployed yet, which security mode governs it, and is the network post-quantum-only for it.
// Everything here is derived from state the node already enforces (code at the address and the
// AccountControlRegistry record); nothing is assumed from the address format.

// Security-mode scale shared with the wallet and the legacy rpc-gateway labels.
const (
	minervaSecurityModeLegacy            = 0
	minervaSecurityModeSmartAccountReady = 1
	minervaSecurityModePQNative          = 4
)

var minervaSecurityModeLabels = map[int]string{
	minervaSecurityModeLegacy:            "Legacy",
	minervaSecurityModeSmartAccountReady: "Smart Account Ready",
	2:                                    "Hybrid Protected",
	3:                                    "PQ Ready",
	minervaSecurityModePQNative:          "PQ Native",
}

// SmartAccountDeploymentStateResult is the result of minerva_getSmartAccountDeploymentState.
type SmartAccountDeploymentStateResult struct {
	Address     common.Address `json:"address"`
	BlockNumber hexutil.Uint64 `json:"blockNumber"`
	Deployed    bool           `json:"deployed"`
	CodeHash    common.Hash    `json:"codeHash"`
	CodeSize    hexutil.Uint64 `json:"codeSize"`
	// HasControlRecord says whether the AccountControlRegistry knows the address, which is
	// what makes deployed code a Minerva account rather than an arbitrary contract.
	HasControlRecord bool           `json:"hasControlRecord"`
	Factory          common.Address `json:"factory"`
}

// AccountReadinessRecord mirrors the AccountControlRegistry record in the shape wallets read.
type AccountReadinessRecord struct {
	IsMinervaAccount      bool           `json:"isMinervaAccount"`
	SecurityMode          int            `json:"securityMode"`
	PQPublicKeyCommitment common.Hash    `json:"pqPublicKeyCommitment"`
	Algorithm             hexutil.Uint64 `json:"algorithm"`
	AlgorithmName         string         `json:"algorithmName"`
	PolicyVersion         hexutil.Uint64 `json:"policyVersion"`
	ControlRuleActive     bool           `json:"controlRuleActive"`
}

// AccountSecurityModeResult is the result of minerva_getAccountSecurityMode.
type AccountSecurityModeResult struct {
	Address                     common.Address `json:"address"`
	BlockNumber                 hexutil.Uint64 `json:"blockNumber"`
	Mode                        string         `json:"mode"`
	RegistryMode                *int           `json:"registryMode"`
	Deployed                    bool           `json:"deployed"`
	VerifiedMinervaAccount      bool           `json:"verifiedMinervaAccount"`
	Evidence                    string         `json:"evidence"`
	LegacyCompatibilityPossible bool           `json:"legacyCompatibilityPossible"`
	PQRequired                  bool           `json:"pqRequired"`
	Claim                       string         `json:"claim"`
}

// AccountReadinessResult is the result of minerva_getAccountReadiness.
type AccountReadinessResult struct {
	Address                     common.Address          `json:"address"`
	BlockNumber                 hexutil.Uint64          `json:"blockNumber"`
	AccountType                 string                  `json:"accountType"`
	Deployed                    bool                    `json:"deployed"`
	VerifiedMinervaAccount      bool                    `json:"verifiedMinervaAccount"`
	Evidence                    string                  `json:"evidence"`
	LegacyCompatibilityPossible bool                    `json:"legacyCompatibilityPossible"`
	SecurityMode                string                  `json:"securityMode"`
	RegistryMode                *int                    `json:"registryMode"`
	Readiness                   *AccountReadinessRecord `json:"readiness"`
	PQRequired                  bool                    `json:"pqRequired"`
	ECDSAControl                bool                    `json:"ecdsaControl"`
}

// minervaAccountView is the shared state read behind the three account methods.
type minervaAccountView struct {
	blockNumber       uint64
	deployed          bool
	codeHash          common.Hash
	codeSize          uint64
	control           core.MinervaAccountControl
	controlRuleActive bool
	pqRequired        bool
}

func (s *MinervaTransactionAPI) minervaAccountView(ctx context.Context, address common.Address, blockNrOrHash *rpc.BlockNumberOrHash) (*minervaAccountView, error) {
	bnh := rpc.BlockNumberOrHashWithNumber(rpc.LatestBlockNumber)
	if blockNrOrHash != nil {
		bnh = *blockNrOrHash
	}
	state, header, err := s.b.StateAndHeaderByNumberOrHash(ctx, bnh)
	if state == nil || err != nil {
		return nil, err
	}
	config := s.b.ChainConfig()
	next := new(big.Int).Add(header.Number, common.Big1)
	codeHash := state.GetCodeHash(address)
	return &minervaAccountView{
		blockNumber:       header.Number.Uint64(),
		deployed:          codeHash != (common.Hash{}) && codeHash != types.EmptyCodeHash,
		codeHash:          codeHash,
		codeSize:          uint64(state.GetCodeSize(address)),
		control:           core.ReadMinervaAccountControl(state, address),
		controlRuleActive: core.IsMinervaAccountControlEnabled(config, next),
		pqRequired:        config.IsEnabled(config.GetMinervaNativeOnlyTransition, next),
	}, nil
}

func minervaAlgorithmName(algorithm uint8) string {
	if algorithm == types.MinervaPQAlgorithmMLDSA65 {
		return "ML-DSA-65"
	}
	return "unknown"
}

// registryMode maps the on-chain facts onto the wallet's security-mode scale. A control record
// is the only evidence of a Minerva account; deployed code without one is some other contract.
func (v *minervaAccountView) registryMode() *int {
	if !v.control.Exists {
		return nil
	}
	mode := minervaSecurityModePQNative
	return &mode
}

func (v *minervaAccountView) evidence() string {
	switch {
	case v.control.Exists:
		return "account-control-registry"
	case v.deployed:
		return "contract-code"
	default:
		return "counterfactual-assumed"
	}
}

func (v *minervaAccountView) modeLabel() string {
	if mode := v.registryMode(); mode != nil {
		return minervaSecurityModeLabels[*mode]
	}
	switch {
	case v.deployed:
		return "Contract (no control record)"
	case v.pqRequired:
		return "PQ Native Pending Deployment"
	default:
		return "Legacy Compatible"
	}
}

func (v *minervaAccountView) accountType() string {
	switch {
	case v.control.Exists:
		return "Minerva Smart Account"
	case v.deployed:
		return "Contract"
	default:
		return "Counterfactual Minerva Account"
	}
}

// GetSmartAccountDeploymentState reports whether a Minerva account's code is on chain yet.
// Counterfactual accounts are deployed by their first native transaction, so `deployed: false`
// with no control record is the normal state of a fresh wallet address.
func (s *MinervaTransactionAPI) GetSmartAccountDeploymentState(ctx context.Context, address common.Address, blockNrOrHash *rpc.BlockNumberOrHash) (*SmartAccountDeploymentStateResult, error) {
	v, err := s.minervaAccountView(ctx, address, blockNrOrHash)
	if err != nil {
		return nil, err
	}
	return &SmartAccountDeploymentStateResult{
		Address:          address,
		BlockNumber:      hexutil.Uint64(v.blockNumber),
		Deployed:         v.deployed,
		CodeHash:         v.codeHash,
		CodeSize:         hexutil.Uint64(v.codeSize),
		HasControlRecord: v.control.Exists,
		Factory:          types.MinervaSystemAccountFactory,
	}, nil
}

// GetAccountSecurityMode names the security mode that governs an address, with the evidence
// the label rests on.
func (s *MinervaTransactionAPI) GetAccountSecurityMode(ctx context.Context, address common.Address, blockNrOrHash *rpc.BlockNumberOrHash) (*AccountSecurityModeResult, error) {
	v, err := s.minervaAccountView(ctx, address, blockNrOrHash)
	if err != nil {
		return nil, err
	}
	return &AccountSecurityModeResult{
		Address:                     address,
		BlockNumber:                 hexutil.Uint64(v.blockNumber),
		Mode:                        v.modeLabel(),
		RegistryMode:                v.registryMode(),
		Deployed:                    v.deployed,
		VerifiedMinervaAccount:      v.control.Exists,
		Evidence:                    v.evidence(),
		LegacyCompatibilityPossible: !v.pqRequired && !v.control.Exists && !v.deployed,
		PQRequired:                  v.pqRequired,
		Claim:                       "Minerva accounts authorise every transaction with ML-DSA-65; once the native-only rule is active no ECDSA key can move funds.",
	}, nil
}

// GetAccountReadiness is the wallet's one-call account summary: type, mode, the control record
// behind it, and whether the network requires post-quantum authorisation at the next block.
func (s *MinervaTransactionAPI) GetAccountReadiness(ctx context.Context, address common.Address, blockNrOrHash *rpc.BlockNumberOrHash) (*AccountReadinessResult, error) {
	v, err := s.minervaAccountView(ctx, address, blockNrOrHash)
	if err != nil {
		return nil, err
	}
	var readiness *AccountReadinessRecord
	if v.control.Exists {
		readiness = &AccountReadinessRecord{
			IsMinervaAccount:      true,
			SecurityMode:          minervaSecurityModePQNative,
			PQPublicKeyCommitment: v.control.Commitment,
			Algorithm:             hexutil.Uint64(v.control.Algorithm),
			AlgorithmName:         minervaAlgorithmName(v.control.Algorithm),
			PolicyVersion:         hexutil.Uint64(v.control.PolicyVersion),
			ControlRuleActive:     v.controlRuleActive,
		}
	}
	return &AccountReadinessResult{
		Address:                     address,
		BlockNumber:                 hexutil.Uint64(v.blockNumber),
		AccountType:                 v.accountType(),
		Deployed:                    v.deployed,
		VerifiedMinervaAccount:      v.control.Exists,
		Evidence:                    v.evidence(),
		LegacyCompatibilityPossible: !v.pqRequired && !v.control.Exists && !v.deployed,
		SecurityMode:                v.modeLabel(),
		RegistryMode:                v.registryMode(),
		Readiness:                   readiness,
		PQRequired:                  v.pqRequired,
		ECDSAControl:                !v.pqRequired,
	}, nil
}
