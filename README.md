# Minerva Network

Minerva Network is a separate chain/backend workspace for a mineable EVM L1 with PQ-native Minerva smart accounts.

Minerva-native means **No EOA anywhere**. The canonical user, service, miner reward, treasury, and protocol/admin address is a Minerva wallet address backed by a Minerva Account or a stricter PQ policy.

This repository is intentionally separate from the Minerva Wallet repo. It owns the L1 devnet, shared chain metadata, smart-account contracts, node-specific cryptography code, lightweight RPC/faucet/indexer services, and protocol documentation.

## First Milestone

The first local milestone is:

- a local Minerva devnet with chain ID `77137`
- native gas coin `MRV`
- PoW/CoreGeth-family node configuration
- standard Ethereum JSON-RPC
- Minerva RPC helper methods through the gateway
- a local CoreGeth fork with the native ML-DSA-65 verifier precompile at `0x0000000000000000000000000000000000004D00`
- PQ-only default Minerva smart accounts
- deterministic account factory deployment
- faucet, dev PQ relayer, indexer (SQLite), explorer (Next.js) and explorer-lite service surfaces

The default account model is not ECDSA. Minerva Accounts are `0x` smart accounts controlled by ML-DSA authorization.

The previous testnet scaffold that used service EOAs has been discarded. It is not the final Minerva architecture. The devnet now uses the PQ-native transaction layer in `docs/architecture/pq-native-transaction-layer.md`: Minerva wallet addresses submit and pay for transactions with ML-DSA authorization, canonical account contracts are installed at genesis, and legacy Ethereum transaction types are disabled on Minerva-native networks.

## Commands

```sh
pnpm install
pnpm typecheck
pnpm docs:acceptance
pnpm admin:acceptance
pnpm research:sphincs-minus:smoke
pnpm proofs:verify --help
pnpm test
pnpm contracts:build
pnpm contracts:test
pnpm go:test
pnpm coregeth:test
pnpm devnet:health
pnpm node:doctor          # minerva doctor: identity, forks, system contracts, genesis hash, head, clock, peers, disk
pnpm testnet:minerva:material && pnpm testnet:minerva:preflight   # Minerva testnet launch material (docs/testnet/minerva-launch.md)
```

Build the local Minerva CoreGeth fork, then run the full local proof:

```sh
pnpm coregeth:build
pnpm devnet:acceptance
```

External testnet node operators build the node image from this repository:

```sh
docker build -f infra/Dockerfile.node -t minerva/minerva-geth:local .
```

Public testnet config, genesis hash, and the bootnode enode live in
`clients/minerva-node/config/minerva-testnet/` and at `https://testnet.minervachain.org`
(`/genesis.json`, `/bootnodes.json`). Start sync-only first, verify the block 0 hash with
`minerva-geth genesis-hash`, verify `net_peerCount >= 1`, compare a recent block hash with
`https://testnet.minervachain.org/rpc`, then enable mining.

For manual devnet work:

```sh
pnpm devnet:start
pnpm contracts:deploy:devnet
pnpm rpc:start
pnpm faucet:start
pnpm pq-relayer:start
pnpm indexer:start
pnpm explorer-lite:start
pnpm devnet:pq-smoke
pnpm devnet:pq-admin-smoke
pnpm devnet:explorer-smoke
pnpm devnet:proof-pack
pnpm devnet:wallet-pq-smoke
pnpm devnet:wallet-pq-rotate-smoke
pnpm devnet:wallet-pq-backup-smoke
pnpm devnet:wallet-app-acceptance
pnpm devnet:wallet-app-ui-smoke
pnpm devnet:stop
pnpm devnet:reset
```

## Explorer

The public testnet explorer is https://testnet.minervachain.org/explorer (`apps/explorer`, a Next.js
app) over the indexer at https://testnet.minervachain.org/api/indexer (`services/indexer`, SQLite
store; API in `docs/explorer/indexer-api.md`). It shows blocks, MinervaPQTxV1 transactions with their
ML-DSA-65 authorization, PQ accounts, tokens, contracts with verified sources, proof bundles and
daily charts. Locally: `pnpm indexer:start` then `pnpm explorer:start` (port 3050; set
`NEXT_PUBLIC_INDEXER_URL=http://127.0.0.1:18549`). Contract verification: `pnpm explorer:verify-contracts`
submits the Foundry standard JSON of the known contracts to an indexer (`MINERVA_INDEXER_URL`).

An independent upstream Blockscout runs next to it at https://blockscout.minervachain.org
(`infra/blockscout`, built from the Blockscout v12.1.0 / frontend v2.13.1 sources without patches)
against a dedicated archive node (`minerva-archive-node` in `infra/docker-compose.minerva-testnet.yml`),
so anyone can cross-check what the Minerva explorer shows. See `infra/blockscout/README.md`.

Explorer-lite proof views are available when `pnpm explorer-lite:start` and `pnpm indexer:start` are running:

```text
http://127.0.0.1:18547/proofs/pq-accounts
http://127.0.0.1:18547/proofs/faucet
http://127.0.0.1:18547/proofs/admin-vaults
```

Each detail view links to a downloadable JSON proof bundle. To verify a bundle independently against live RPC state:

```sh
pnpm proofs:verify --rpc http://127.0.0.1:18545/rpc --bundle ./proof.json
```

To export a durable, verified devnet evidence folder:

```sh
pnpm devnet:proof-pack
```

The proof pack is written under `artifacts/proofs/$MINERVA_NETWORK/<timestamp>/` (default `devnet`) with `manifest.json`, the three proof bundles, `verifier-report.json`, `indexer-status.json`, and `acceptance-summary.txt`.

## Publishing the SDK to npm

`@minervaquantum/chain-config`, `@minervaquantum/pq-native-tx` and `@minervaquantum/sdk` are the only packages
meant for the registry (`"private": false`, MIT, `files` limited to `dist`, README and LICENSE).
Everything else in this workspace stays private.

```sh
pnpm sdk:pack                      # build, typecheck, test, then pack the three tarballs for inspection
npm login                          # once, with an account that owns the npm scope
pnpm sdk:publish                   # publish in dependency order; pass --otp <code> when 2FA asks for it
```

`sdk:publish` also accepts `NPM_TOKEN` (or `NODE_AUTH_TOKEN`) for CI; the token is written to a
temporary npmrc that is removed afterwards. Bump the three versions together before a release:
`@minervaquantum/sdk` pins the exact versions of the other two when packed.

## Hash-Based PQ Research

Vitalik Buterin's SPHINCS- snapshot is vendored under `third_party/sphincsminus` (upstream `https://github.com/vbuterin/sphincsminus`).

This is not consensus code and is not a default Minerva Account signing mode. It is the hash-based fallback research track for future SPHINCS/SLH-DSA evaluation.

```sh
pnpm research:sphincs-minus:smoke
```

## Public testnet

The Minerva testnet (chain ID `77138`) is live at `https://testnet.minervachain.org`: JSON-RPC at
`/rpc`, faucet at `/faucet`, PQ relayer at `/pq-dev/send-raw`, genesis and bootnode published at
the root. The launch runbook, material generator and preflight are in
`docs/testnet/minerva-launch.md`:

```sh
pnpm testnet:minerva:material
pnpm testnet:minerva:preflight
docker compose -f infra/docker-compose.minerva-testnet.yml --env-file <generated env file> up -d
```

Services select their runtime profile with `MINERVA_NETWORK=minerva-devnet` or
`MINERVA_NETWORK=minerva-testnet` (`devnet` and `testnet` are accepted short names).
`infra/docker-compose.yml` wires the local devnet services; `infra/nginx/` holds the live public
gateway configuration (TLS, per-IP rate limits, static genesis and bootnode files).

Set `MINERVA_COREGETH_BIN` only if you want to run a different CoreGeth-compatible binary.

## Important Boundary

The devnet claim is intentionally scoped: breaking ECDSA/secp256k1 alone cannot move funds from default Minerva Accounts because their execution path requires an ML-DSA-65 signature verified by the Minerva precompile. The broader public claim is tracked in `docs/security/threat-model.md` and `docs/quantum-readiness/coverage-matrix.md`.

Legacy EOA usage is outside the Minerva-native flow. Native devnet/testnet/mainnet must use Minerva wallet addresses, genesis/system contract installation, and rejected legacy Ethereum transaction types. Run `pnpm pq-native:acceptance` to check this boundary.
