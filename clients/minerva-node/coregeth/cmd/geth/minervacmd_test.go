package main

import (
	"errors"
	"math/big"
	"testing"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
)

func healthyDoctorFacts() doctorFacts {
	zero := hexutil.Uint64(0)
	now := time.Unix(1_800_000_000, 0)
	return doctorFacts{
		RPCURL:         "http://127.0.0.1:8545",
		ChainID:        big.NewInt(77137),
		NetworkID:      "77137",
		HeadNumber:     120,
		HeadTime:       uint64(now.Unix()) - 5,
		GenesisHash:    common.HexToHash("0xaa"),
		PeerCountKnown: true,
		MiningKnown:    true,
		Mining:         true,
		ClientVersion:  "CoreGeth/minerva",
		Modules:        map[string]string{"eth": "1.0", "minerva": "1.0"},
		NetworkInfo: &doctorNetworkInfo{
			ChainID: 77137,
			Forks: map[string]*hexutil.Uint64{
				"minervaNativeOnly": &zero, "minervaMLDSA65Precompile": &zero, "minervaAccountControl": &zero, "minervaEmission": &zero,
			},
			ActiveAtNext: map[string]bool{
				"minervaNativeOnly": true, "minervaMLDSA65Precompile": true, "minervaAccountControl": true, "minervaEmission": true,
			},
		},
		FactoryCode:  7000,
		RegistryCode: 1700,
		CodeKnown:    true,
		Now:          now,
	}
}

func levelsOf(checks []doctorCheck) map[string]doctorLevel {
	out := map[string]doctorLevel{}
	for _, c := range checks {
		out[c.Name] = c.Level
	}
	return out
}

func TestMinervaDoctorHealthyDevnetHasNoFailures(t *testing.T) {
	levels := levelsOf(evaluateMinervaDoctor(healthyDoctorFacts()))
	for name, level := range levels {
		if level == doctorFail {
			t.Fatalf("unexpected failure %s", name)
		}
	}
	for _, name := range []string{"rpc", "chain-id", "rpc-modules", "forks", "system-contracts", "head"} {
		if levels[name] != doctorPass {
			t.Fatalf("%s should pass, got %s", name, levels[name])
		}
	}
	if levels["peers"] != doctorInfo {
		t.Fatalf("a single-node devnet without peers is informational, got %s", levels["peers"])
	}
}

func TestMinervaDoctorFailures(t *testing.T) {
	cases := map[string]struct {
		mutate func(*doctorFacts)
		check  string
		level  doctorLevel
	}{
		"unreachable rpc": {func(f *doctorFacts) { f.RPCError = errors.New("connection refused") }, "rpc", doctorFail},
		"wrong chain id for the requested profile": {func(f *doctorFacts) {
			f.ExpectedNetwork, f.ExpectedChainID = "minerva-testnet", 77138
		}, "chain-id", doctorFail},
		"unknown chain id": {func(f *doctorFacts) { f.ChainID = big.NewInt(1) }, "chain-id", doctorWarn},
		"minerva namespace hidden": {func(f *doctorFacts) { delete(f.Modules, "minerva") }, "rpc-modules", doctorWarn},
		"fork not configured": {func(f *doctorFacts) { f.NetworkInfo.Forks["minervaAccountControl"] = nil }, "forks", doctorFail},
		"fork configured in the future": {func(f *doctorFacts) {
			f.NetworkInfo.ActiveAtNext["minervaEmission"] = false
		}, "forks", doctorWarn},
		"network info missing": {func(f *doctorFacts) { f.NetworkInfo, f.NetworkInfoErr = nil, errors.New("method not found") }, "forks", doctorFail},
		"system contracts missing": {func(f *doctorFacts) { f.RegistryCode = 0 }, "system-contracts", doctorFail},
		"genesis hash differs": {func(f *doctorFacts) {
			f.GenesisFile, f.FileGenesisHash = "genesis.json", common.HexToHash("0xbb")
		}, "genesis-hash", doctorFail},
		"genesis hash matches": {func(f *doctorFacts) {
			f.GenesisFile, f.FileGenesisHash = "genesis.json", common.HexToHash("0xaa")
		}, "genesis-hash", doctorPass},
		"genesis forks differ": {func(f *doctorFacts) {
			one := uint64(1)
			f.GenesisFile = "genesis.json"
			f.FileGenesisHash = common.HexToHash("0xaa")
			f.FileForks = map[string]*uint64{"minervaNativeOnly": &one}
		}, "genesis-forks", doctorFail},
		"head in the future": {func(f *doctorFacts) { f.HeadTime = uint64(f.Now.Unix()) + 600 }, "clock", doctorFail},
		"stale head": {func(f *doctorFacts) { f.HeadTime = uint64(f.Now.Unix()) - 3600 }, "head", doctorWarn},
		"stale head while syncing": {func(f *doctorFacts) {
			f.HeadTime = uint64(f.Now.Unix()) - 3600
			f.Syncing = true
		}, "head", doctorInfo},
		"no peers on testnet": {func(f *doctorFacts) { f.ChainID = big.NewInt(77138) }, "peers", doctorWarn},
		"low disk": {func(f *doctorFacts) { f.DataDir, f.DiskFreeBytes, f.DiskKnown = "/data", 1 << 30, true }, "disk", doctorFail},
		"disk ok": {func(f *doctorFacts) { f.DataDir, f.DiskFreeBytes, f.DiskKnown = "/data", 100 << 30, true }, "disk", doctorPass},
	}
	for name, tc := range cases {
		facts := healthyDoctorFacts()
		tc.mutate(&facts)
		levels := levelsOf(evaluateMinervaDoctor(facts))
		if levels[tc.check] != tc.level {
			t.Errorf("%s: check %s = %s, want %s", name, tc.check, levels[tc.check], tc.level)
		}
	}
}
