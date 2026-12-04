# minerva-mainnet (chain id 77139)

**Status: LAUNCHED 2026-12-04 03:00 UTC.** Genesis hash `0xc6c1ed201cf79b13116217843a4711628f02d58bedfa4100a7fb3b4385f7dd07` is final; the
parameters and allocations below are what the live chain runs. The candidate keys listed under
"Accounts written into the genesis" became the live keys at launch.

The `minerva-testnet` rules (native-only transactions, ML-DSA-65 precompile at `0x...4D00`, account
control, emission schedule, all active at block 0) with chain id and network id 77139, genesis
difficulty `0x600000`, gas limit `0x1c9c380` (30M), `extraData` "Minerva mainnet", timestamp 0, and the
allocations of `MErva/docs/05-supply-statement.md` section 3 and nothing else.

## Live network (2026-12-04)

| | |
|---|---|
| Genesis hash | `0xc6c1ed201cf79b13116217843a4711628f02d58bedfa4100a7fb3b4385f7dd07` |
| Chain id / network id | 77139 |
| Bootnode 1 | `enode://d2c423002b5fe7564791948210966b521434010ccf7041d31df0205ffe4a31223895974f1778ede6e742bea0ab4cb7f25f8833e2c7da5bde0d35d2ee0240aa17@40.160.80.95:30303` (host `minerva-mainnet-1`, OVH ns1033947, Advance-5; manifest `bootnodes.json` in this directory, node key on the server) |
| Bootnode 2 | `enode://78cf6e41f4c046cdbfce7b339f1ed4cbb54ff30660323e323fa12f9717bcd865aa4c5619aea0368e904e7b83e858c71f491eb6e1b0a3282a80d4ae0fb9ff0bd0@148.113.222.230:30303` (host `minerva-mainnet-2`, OVH ns5039391, same Advance-5 model; node key on that server) |
| Miner etherbase (both hosts) | `0x8d9995f821f7EcA7FcE62bb81Ce20B84e4Ac5792` (PQ account, seed `~/.minerva/minerva-mainnet-miner.seed` on the operator laptop; host 1 mines with 8 threads, host 2 with 16) |
| Public endpoints (DNS pending) | `https://mainnet.minervachain.org/` facts page with `genesis.json` and `bootnodes.json`, `/rpc`, `/pq-dev/send-raw`, `/api/indexer/`, `/explorer`; Blockscout at `https://blockscout-mainnet.minervachain.org` |

## Genesis allocations

| Address | Contract | Balance | Storage written at genesis |
|---|---|---|---|
| `0x...0201` to `0x...0204` | Minerva system contracts | 0 | none |
| `0x...0205` | `MinervaMigrationReserve` | 1,000,000 MRV | slot 0 controller = `0x1B8b01c78A71139A2796ce34a306304A58Cbc613` |
| `0x...0301` | `MinervaBridgeMessageRegistry` | 0 | owner/roles for the bridge admin |
| `0x...0302` | `MinervaPQGuardianVerifier` (ML-DSA-65) | 0 | 3 guardian public keys, threshold 2, key hashes `0x2b11ea29...80ce`, `0x372ba034...52d7`, `0x13a25acb...3c46` |
| `0x...0303` | `MinervaNativeBridgeVault` | 994,141,665 MRV as `protocolInventory` | remote chain 4663 asset `0xBCc08d83dEFafd003ec20dBAB1De2bf9E9E5E880` (MRV ERC-20), caps min 1 MRV / single 100,000 MRV / daily 500,000 MRV, fee 30 bps, expiry margin 900 s, `RELAYER_ROLE` = `0x5D43f0D008fBcF441145aC547bc8b967247D2fC3` |
| **Total** | | **995,141,665 MRV** | plus 21,000,000 MRV of mined issuance = 1,016,141,665 MRV |

No other account holds a balance. The relayer account starts with 0 MRV and must be funded from
mined MRV, so the genesis allocation equals the supply statement exactly. Records:
`contracts/deployments/minerva-mainnet/{deployments.json,bridge-deployments.json}`.

## Accounts written into the genesis (candidate keys)

All three are Minerva PQ accounts (ML-DSA-65). Their seeds were generated on the operator laptop on
2026-12-04 and are **not** in this repository:

| Role | Address / key hashes | Seed location (operator only) |
|---|---|---|
| Bridge admin: `DEFAULT_ADMIN`, pauser, cap manager on `0x...0301`/`0x...0302`/`0x...0303`; migration-reserve controller | `0x1B8b01c78A71139A2796ce34a306304A58Cbc613` | `~/.minerva/minerva-mainnet-admin.seed` |
| Bridge relayer (`RELAYER_ROLE` on the vault) | `0x5D43f0D008fBcF441145aC547bc8b967247D2fC3` | `~/.minerva/minerva-mainnet-relayer.seed` |
| Guardians (ML-DSA-65, 2 of 3) | key hashes above | `~/.minerva/bridge-mainnet-pq-guardians.env` |

Decision before launch: keep these keys or regenerate them on separate, offline machines held by
different people (recommended for the admin and the guardians). Regenerating changes the genesis
hash; do it before anything is published.

## Rebuild

```sh
forge build --root contracts
MINERVA_MIGRATION_RESERVE_CONTROLLER=<admin address> \
  node scripts/devnet/install-system-contracts.mjs --network minerva-mainnet --skip-generated-sources
# bridge contracts (from MErva/bridge; needs the guardian public keys in the environment)
MINERVA_BRIDGE_ENV_FILE=.env.mainnet.local MINERVA_GUARDIAN_SCHEME=mldsa65 MINERVA_GUARDIAN_THRESHOLD=2 \
  MINERVA_BRIDGE_ADMIN_ADDRESS=<admin> MINERVA_BRIDGE_GUARDIAN_ADDRESS=<relayer> \
  MINERVA_BRIDGE_REMOTE_CHAINS=4663:0xBCc08d83dEFafd003ec20dBAB1De2bf9E9E5E880 \
  MINERVA_BRIDGE_INITIAL_NATIVE_LIQUIDITY_WEI=994141665000000000000000000 MINERVA_BRIDGE_GUARDIAN_GAS_BALANCE_WEI=0 \
  node scripts/minerva/install-native-bridge-genesis.mjs --network minerva-mainnet
# launch material (reuse the bootnode key so the enode stays valid)
MINERVA_NETWORK=minerva-mainnet MINERVA_BOOTNODE_PUBLIC_HOSTS=40.160.80.95,148.113.222.230 MINERVA_BOOTNODE_MIN_COUNT=2 \
  MINERVA_BOOTNODE_KEY_DIR=artifacts/mainnet/minerva-launch/<old stamp>/keys \
  MINERVA_TESTNET_MATERIAL_DIR=artifacts/mainnet/minerva-launch MINERVA_TESTNET_MATERIAL_STAMP=<stamp> \
  bash scripts/testnet/minerva-launch-material.sh
MINERVA_MINERVA_ENV_FILE=artifacts/mainnet/minerva-launch/<stamp>/.env.minerva-mainnet.local pnpm testnet:minerva:preflight
```

## Decisions taken at launch (2026-12-04)

1. Keys: the candidate admin, relayer and guardian keys were kept. Moving the admin and guardian
   roles to offline-held keys is now an on-chain operation (role grants on `0x...0301`-`0x...0303`,
   `setController` on the migration reserve), not a genesis change.
2. Miner etherbase: dedicated PQ account `0x8d99...5792` (above).
3. Difficulty `0x600000` kept; with 24 miner threads the first blocks came every 1-2 s and the
   adjustment raises the difficulty from there.
4. Bridge caps and fee kept (100k single / 500k daily / 30 bps). The bridge is closed: the Robinhood
   Chain adapter is paused and no relayer or guardian service runs yet.
5. Hostnames `mainnet.minervachain.org` and `blockscout-mainnet.minervachain.org` kept; DNS and
   certbot are the next step.

## Host rehearsal (2026-12-04)

The full stack (`infra/docker-compose.minerva-mainnet.yml`: mining node, archive node, indexer,
explorer, PQ relayer, plus `infra/blockscout` with `envs.minerva-mainnet`) was booted on
`minerva-mainnet-1` from this genesis: blocks sealed at difficulty `0x600000` with 4 threads, the
archive node peered through the bootnode enode, indexer and explorer followed the head, Blockscout
indexed from the archive node. The rehearsal chain and its volumes were deleted afterwards and the live chain started from the same
files at 03:00 UTC.

Host 2 (`minerva-mainnet-2`, 148.113.222.230) runs the same node image from the same compose file with
the host 2 env variant (`.env.minerva-mainnet.host2.local`: bootnode-2 key, its own NAT address) and
only the `minerva-node` service: `docker compose -f docker-compose.minerva-mainnet.yml --env-file <env> up -d minerva-node`.
It is the second bootnode and a second miner; indexer, explorer and Blockscout stay on host 1.
