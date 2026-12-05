// Copyright 2026 The Minerva Authors
// This file is part of the Minerva CoreGeth fork.

package main

import (
	"context"
	"encoding/json"
	"fmt"
	"math/big"
	"os"
	"sort"
	"strings"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/params/types/genesisT"
	"github.com/ethereum/go-ethereum/rpc"
	"github.com/urfave/cli/v2"
)

var (
	doctorRPCFlag = &cli.StringFlag{
		Name:  "rpc",
		Usage: "HTTP or IPC endpoint of the node to check",
		Value: "http://127.0.0.1:8545",
	}
	doctorNetworkFlag = &cli.StringFlag{
		Name:  "network",
		Usage: "Expected network profile: minerva-devnet, minerva-testnet or minerva-mainnet (checks the chain id)",
	}
	doctorGenesisFlag = &cli.StringFlag{
		Name:  "genesis",
		Usage: "genesis.json to compare against the node's block 0 and fork activations",
	}
	doctorDataDirFlag = &cli.StringFlag{
		Name:  "datadir",
		Usage: "Data directory whose free disk space is checked",
	}
	doctorJSONFlag = &cli.BoolFlag{
		Name:  "json",
		Usage: "Print the report as JSON",
	}
	doctorCommand = &cli.Command{
		Action:    minervaDoctor,
		Name:      "doctor",
		Usage:     "Check a Minerva node: chain identity, fork activations, system contracts, sync, mining, clock and disk",
		ArgsUsage: " ",
		Flags:     []cli.Flag{doctorRPCFlag, doctorNetworkFlag, doctorGenesisFlag, doctorDataDirFlag, doctorJSONFlag},
		Category:  "MINERVA COMMANDS",
		Description: `
minerva doctor talks to a running node over RPC and reports PASS / WARN / FAIL
lines a miner or operator can act on: wrong chain id, missing Minerva fork
activations, missing system contracts, a genesis that differs from the one the
network published, a stale or future head, no peers, low disk. The exit code is
1 when any check fails, so it can gate a release or a service start.`,
	}
)

var genesisHashCommand = &cli.Command{
	Action:    minervaGenesisHash,
	Name:      "genesis-hash",
	Usage:     "Print the block-0 hash a genesis.json produces (what operators publish and `doctor --genesis` checks)",
	ArgsUsage: "<genesis.json>",
	Flags:     []cli.Flag{doctorJSONFlag},
	Category:  "MINERVA COMMANDS",
}

func minervaGenesisHash(ctx *cli.Context) error {
	if ctx.NArg() != 1 {
		return fmt.Errorf("usage: genesis-hash <genesis.json>")
	}
	hash, chainID, forks, err := readDoctorGenesis(ctx.Args().First())
	if err != nil {
		return err
	}
	if ctx.Bool(doctorJSONFlag.Name) {
		forkMap := map[string]*uint64{}
		for name, at := range forks {
			forkMap[name] = at
		}
		return json.NewEncoder(os.Stdout).Encode(map[string]any{"genesisHash": hash, "chainId": chainID.String(), "forks": forkMap})
	}
	fmt.Println(hash.Hex())
	return nil
}

// minervaExpectedChainIDs maps network profiles to chain ids.
var minervaExpectedChainIDs = map[string]uint64{
	"minerva-devnet":  77137,
	"minerva-testnet": 77138,
	"minerva-mainnet": 77139,
}

type doctorLevel string

const (
	doctorPass doctorLevel = "PASS"
	doctorWarn doctorLevel = "WARN"
	doctorFail doctorLevel = "FAIL"
	doctorInfo doctorLevel = "INFO"
)

type doctorCheck struct {
	Level   doctorLevel `json:"level"`
	Name    string      `json:"name"`
	Message string      `json:"message"`
}

// doctorNetworkInfo mirrors ethapi.NetworkInfoResult (kept local so the command
// does not import the API package).
type doctorNetworkInfo struct {
	ChainID         hexutil.Uint64             `json:"chainId"`
	NetworkID       hexutil.Uint64             `json:"networkId"`
	GenesisHash     common.Hash                `json:"genesisHash"`
	HeadNumber      hexutil.Uint64             `json:"headNumber"`
	HeadTimestamp   hexutil.Uint64             `json:"headTimestamp"`
	Forks           map[string]*hexutil.Uint64 `json:"forks"`
	ActiveAtNext    map[string]bool            `json:"activeAtNext"`
	SystemContracts map[string]common.Address  `json:"systemContracts"`
	Precompiles     map[string]common.Address  `json:"precompiles"`
}

// doctorFacts is everything the checks look at, gathered first so the
// evaluation is a pure function (and unit-testable).
type doctorFacts struct {
	RPCURL         string
	RPCError       error
	ChainID        *big.Int
	NetworkID      string
	HeadNumber     uint64
	HeadTime       uint64
	GenesisHash    common.Hash
	PeerCount      uint64
	PeerCountKnown bool
	Syncing        bool
	Mining         bool
	MiningKnown    bool
	ClientVersion  string
	Modules        map[string]string
	NetworkInfo    *doctorNetworkInfo
	NetworkInfoErr error
	FactoryCode    int
	RegistryCode   int
	CodeKnown      bool

	ExpectedNetwork string
	ExpectedChainID uint64
	GenesisFile     string
	FileGenesisHash common.Hash
	FileForks       map[string]*uint64
	FileChainID     *big.Int
	FileError       error
	DataDir         string
	DiskFreeBytes   uint64
	DiskKnown       bool
	Now             time.Time
}

var minervaDoctorForks = []string{"minervaNativeOnly", "minervaMLDSA65Precompile", "minervaAccountControl", "minervaEmission"}

// minervaDoctorOptionalForks are network upgrades after genesis. A chain need not
// schedule them, but when either the node or the genesis file does, the two must agree.
var minervaDoctorOptionalForks = []string{"minervaHashLadder"}

func minervaDoctor(ctx *cli.Context) error {
	facts := gatherDoctorFacts(ctx)
	checks := evaluateMinervaDoctor(facts)
	failed := 0
	if ctx.Bool(doctorJSONFlag.Name) {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		if err := enc.Encode(map[string]any{"rpc": facts.RPCURL, "checks": checks}); err != nil {
			return err
		}
	} else {
		fmt.Printf("minerva doctor: %s\n", facts.RPCURL)
	}
	counts := map[doctorLevel]int{}
	for _, c := range checks {
		counts[c.Level]++
		if c.Level == doctorFail {
			failed++
		}
		if !ctx.Bool(doctorJSONFlag.Name) {
			fmt.Printf("%-4s  %-18s %s\n", c.Level, c.Name, c.Message)
		}
	}
	if !ctx.Bool(doctorJSONFlag.Name) {
		fmt.Printf("summary: %d pass, %d warn, %d fail, %d info\n", counts[doctorPass], counts[doctorWarn], counts[doctorFail], counts[doctorInfo])
	}
	if failed > 0 {
		return fmt.Errorf("minerva doctor: %d check(s) failed", failed)
	}
	return nil
}

func gatherDoctorFacts(ctx *cli.Context) doctorFacts {
	facts := doctorFacts{
		RPCURL:          ctx.String(doctorRPCFlag.Name),
		ExpectedNetwork: ctx.String(doctorNetworkFlag.Name),
		GenesisFile:     ctx.String(doctorGenesisFlag.Name),
		DataDir:         ctx.String(doctorDataDirFlag.Name),
		Now:             time.Now(),
	}
	if facts.ExpectedNetwork != "" {
		facts.ExpectedChainID = minervaExpectedChainIDs[facts.ExpectedNetwork]
	}
	if facts.GenesisFile != "" {
		facts.FileGenesisHash, facts.FileChainID, facts.FileForks, facts.FileError = readDoctorGenesis(facts.GenesisFile)
	}
	if facts.DataDir != "" {
		facts.DiskFreeBytes, facts.DiskKnown = doctorDiskFree(facts.DataDir)
	}

	callCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	client, err := rpc.DialContext(callCtx, facts.RPCURL)
	if err != nil {
		facts.RPCError = err
		return facts
	}
	defer client.Close()

	var chainID hexutil.Big
	if err := client.CallContext(callCtx, &chainID, "eth_chainId"); err != nil {
		facts.RPCError = err
		return facts
	}
	facts.ChainID = chainID.ToInt()
	_ = client.CallContext(callCtx, &facts.NetworkID, "net_version")
	_ = client.CallContext(callCtx, &facts.ClientVersion, "web3_clientVersion")
	_ = client.CallContext(callCtx, &facts.Modules, "rpc_modules")

	var head struct {
		Number    hexutil.Uint64 `json:"number"`
		Timestamp hexutil.Uint64 `json:"timestamp"`
	}
	if err := client.CallContext(callCtx, &head, "eth_getBlockByNumber", "latest", false); err == nil {
		facts.HeadNumber, facts.HeadTime = uint64(head.Number), uint64(head.Timestamp)
	}
	var genesis struct {
		Hash common.Hash `json:"hash"`
	}
	if err := client.CallContext(callCtx, &genesis, "eth_getBlockByNumber", "0x0", false); err == nil {
		facts.GenesisHash = genesis.Hash
	}
	var peers hexutil.Uint64
	if err := client.CallContext(callCtx, &peers, "net_peerCount"); err == nil {
		facts.PeerCount, facts.PeerCountKnown = uint64(peers), true
	}
	var syncing json.RawMessage
	if err := client.CallContext(callCtx, &syncing, "eth_syncing"); err == nil {
		facts.Syncing = strings.TrimSpace(string(syncing)) != "false"
	}
	var mining bool
	if err := client.CallContext(callCtx, &mining, "eth_mining"); err == nil {
		facts.Mining, facts.MiningKnown = mining, true
	}
	var info doctorNetworkInfo
	if err := client.CallContext(callCtx, &info, "minerva_networkInfo"); err != nil {
		facts.NetworkInfoErr = err
	} else {
		facts.NetworkInfo = &info
	}
	var factoryCode, registryCode hexutil.Bytes
	errFactory := client.CallContext(callCtx, &factoryCode, "eth_getCode", types.MinervaSystemAccountFactory, "latest")
	errRegistry := client.CallContext(callCtx, &registryCode, "eth_getCode", types.MinervaSystemAccountControlRegistry, "latest")
	if errFactory == nil && errRegistry == nil {
		facts.FactoryCode, facts.RegistryCode, facts.CodeKnown = len(factoryCode), len(registryCode), true
	}
	return facts
}

func readDoctorGenesis(path string) (common.Hash, *big.Int, map[string]*uint64, error) {
	file, err := os.Open(path)
	if err != nil {
		return common.Hash{}, nil, nil, err
	}
	defer file.Close()
	genesis := new(genesisT.Genesis)
	if err := json.NewDecoder(file).Decode(genesis); err != nil {
		return common.Hash{}, nil, nil, fmt.Errorf("invalid genesis file: %w", err)
	}
	forks := map[string]*uint64{
		"minervaNativeOnly":        genesis.Config.GetMinervaNativeOnlyTransition(),
		"minervaMLDSA65Precompile": genesis.Config.GetMinervaMLDSA65PrecompileTransition(),
		"minervaAccountControl":    genesis.Config.GetMinervaAccountControlTransition(),
		"minervaEmission":          genesis.Config.GetMinervaEmissionTransition(),
		"minervaHashLadder":        genesis.Config.GetMinervaHashLadderTransition(),
	}
	return core.GenesisToBlock(genesis, nil).Hash(), genesis.Config.GetChainID(), forks, nil
}

func evaluateMinervaDoctor(f doctorFacts) []doctorCheck {
	var checks []doctorCheck
	add := func(level doctorLevel, name, format string, args ...any) {
		checks = append(checks, doctorCheck{Level: level, Name: name, Message: fmt.Sprintf(format, args...)})
	}

	if f.FileError != nil {
		add(doctorFail, "genesis-file", "%s: %v", f.GenesisFile, f.FileError)
	}
	if f.DiskKnown {
		const gib = 1 << 30
		switch {
		case f.DiskFreeBytes < 2*gib:
			add(doctorFail, "disk", "%.1f GiB free in %s; the chain will stop growing soon", float64(f.DiskFreeBytes)/gib, f.DataDir)
		case f.DiskFreeBytes < 10*gib:
			add(doctorWarn, "disk", "%.1f GiB free in %s", float64(f.DiskFreeBytes)/gib, f.DataDir)
		default:
			add(doctorPass, "disk", "%.1f GiB free in %s", float64(f.DiskFreeBytes)/gib, f.DataDir)
		}
	}

	if f.RPCError != nil {
		add(doctorFail, "rpc", "%s unreachable: %v", f.RPCURL, f.RPCError)
		return checks
	}
	add(doctorPass, "rpc", "%s answers (%s)", f.RPCURL, strings.TrimSpace(f.ClientVersion))

	chainID := f.ChainID.Uint64()
	profile := ""
	for name, id := range minervaExpectedChainIDs {
		if id == chainID {
			profile = name
		}
	}
	switch {
	case f.ExpectedChainID != 0 && chainID != f.ExpectedChainID:
		add(doctorFail, "chain-id", "node reports %d, expected %d for %s", chainID, f.ExpectedChainID, f.ExpectedNetwork)
	case profile != "":
		add(doctorPass, "chain-id", "%d (%s)", chainID, profile)
	default:
		add(doctorWarn, "chain-id", "%d is not a Minerva chain id (77137 devnet, 77138 testnet, 77139 mainnet)", chainID)
	}
	if f.NetworkID != "" && f.NetworkID != f.ChainID.String() {
		add(doctorWarn, "network-id", "net_version %s differs from chain id %d", f.NetworkID, chainID)
	}
	if f.FileChainID != nil && f.FileChainID.Cmp(f.ChainID) != 0 {
		add(doctorFail, "genesis-file", "genesis file chain id %s differs from node chain id %d", f.FileChainID, chainID)
	}

	if f.Modules != nil {
		if _, ok := f.Modules["minerva"]; ok {
			add(doctorPass, "rpc-modules", "minerva namespace exposed (%s)", doctorModuleList(f.Modules))
		} else {
			add(doctorWarn, "rpc-modules", "minerva namespace not exposed over this endpoint; wallets need --http.api ...,minerva (%s)", doctorModuleList(f.Modules))
		}
	}

	if f.NetworkInfo == nil {
		add(doctorFail, "forks", "minerva_networkInfo unavailable (%v): not a Minerva node or namespace disabled", f.NetworkInfoErr)
	} else {
		var missing, pending []string
		for _, name := range minervaDoctorForks {
			at, ok := f.NetworkInfo.Forks[name]
			if !ok || at == nil {
				missing = append(missing, name)
				continue
			}
			if !f.NetworkInfo.ActiveAtNext[name] {
				pending = append(pending, fmt.Sprintf("%s@%d", name, uint64(*at)))
			}
		}
		switch {
		case len(missing) > 0:
			add(doctorFail, "forks", "not configured: %s (the chain config lacks the Minerva rules)", strings.Join(missing, ", "))
		case len(pending) > 0:
			add(doctorWarn, "forks", "configured but not yet active at the next block: %s", strings.Join(pending, ", "))
		default:
			add(doctorPass, "forks", "native-only, ML-DSA-65 precompile, account control and emission rules active")
		}
		for _, name := range minervaDoctorOptionalForks {
			if at := f.NetworkInfo.Forks[name]; at != nil {
				state := "scheduled"
				if f.NetworkInfo.ActiveAtNext[name] {
					state = "active"
				}
				add(doctorInfo, "upgrade", "%s %s at block %d", name, state, uint64(*at))
			}
		}
		if f.FileForks != nil {
			var diffs []string
			for _, name := range append(append([]string{}, minervaDoctorForks...), minervaDoctorOptionalForks...) {
				node, file := f.NetworkInfo.Forks[name], f.FileForks[name]
				switch {
				case (node == nil) != (file == nil):
					diffs = append(diffs, name)
				case node != nil && file != nil && uint64(*node) != *file:
					diffs = append(diffs, fmt.Sprintf("%s(node %d, file %d)", name, uint64(*node), *file))
				}
			}
			if len(diffs) > 0 {
				add(doctorFail, "genesis-forks", "fork activations differ from %s: %s", f.GenesisFile, strings.Join(diffs, ", "))
			} else {
				add(doctorPass, "genesis-forks", "fork activations match %s", f.GenesisFile)
			}
		}
	}

	if f.GenesisFile != "" && f.FileError == nil {
		if f.FileGenesisHash == f.GenesisHash {
			add(doctorPass, "genesis-hash", "block 0 is %s, as in %s", f.GenesisHash.Hex(), f.GenesisFile)
		} else {
			add(doctorFail, "genesis-hash", "block 0 is %s but %s produces %s; this node is on a different chain", f.GenesisHash.Hex(), f.GenesisFile, f.FileGenesisHash.Hex())
		}
	} else if f.GenesisHash != (common.Hash{}) {
		add(doctorInfo, "genesis-hash", "block 0 is %s (pass --genesis to verify)", f.GenesisHash.Hex())
	}

	if f.CodeKnown {
		if f.FactoryCode == 0 || f.RegistryCode == 0 {
			add(doctorFail, "system-contracts", "account factory %s has %d bytes of code, control registry %s has %d; genesis was built without the Minerva system contracts", types.MinervaSystemAccountFactory.Hex(), f.FactoryCode, types.MinervaSystemAccountControlRegistry.Hex(), f.RegistryCode)
		} else {
			add(doctorPass, "system-contracts", "account factory and control registry deployed at genesis; precompiles %s, %s", vm.MinervaMLDSA65PrecompileAddress.Hex(), vm.MinervaTxContextPrecompileAddress.Hex())
		}
	}

	if f.HeadTime != 0 {
		headTime := time.Unix(int64(f.HeadTime), 0)
		age := f.Now.Sub(headTime)
		switch {
		case age < -60*time.Second:
			add(doctorFail, "clock", "head block %d is %s in the future; fix the system clock (NTP) or peers will reject your blocks", f.HeadNumber, (-age).Round(time.Second))
		case f.Syncing:
			add(doctorInfo, "head", "syncing, head %d is %s old", f.HeadNumber, age.Round(time.Second))
		case age > 10*time.Minute:
			add(doctorWarn, "head", "head %d is %s old; the node is neither syncing nor mining", f.HeadNumber, age.Round(time.Second))
		default:
			add(doctorPass, "head", "head %d, %s old", f.HeadNumber, age.Round(time.Second))
		}
	}

	if f.PeerCountKnown {
		switch {
		case f.PeerCount > 0:
			add(doctorPass, "peers", "%d connected", f.PeerCount)
		case chainID == minervaExpectedChainIDs["minerva-devnet"]:
			add(doctorInfo, "peers", "none (single-node devnet)")
		default:
			add(doctorWarn, "peers", "none; check --bootnodes, the P2P port and NAT")
		}
	}
	if f.MiningKnown {
		if f.Mining {
			add(doctorInfo, "mining", "on")
		} else {
			add(doctorInfo, "mining", "off")
		}
	}
	return checks
}

func doctorModuleList(modules map[string]string) string {
	names := make([]string, 0, len(modules))
	for name := range modules {
		names = append(names, name)
	}
	sort.Strings(names)
	return strings.Join(names, ",")
}
