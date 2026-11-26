# Minerva Devnet (chain ID 77137)

`genesis.json` is the local Minerva devnet. It is a coregeth-style chain config
so every rule is explicit data rather than an implied Ethereum fork.

| Setting | Value | Why |
|---|---|---|
| `chainId` / `networkId` | 77137 | Free on chainid.network; 0x4D ("M") theme. Testnet 77138, mainnet 77139. |
| `minervaNativeOnlyFBlock` | 0 | Blocks may contain only `MinervaPQTxType` (0x4D) transactions; enforced in block validation and state processing. |
| `minervaMLDSA65PrecompileFBlock` | 0 | ML-DSA-65 verifier at `0x...4D00`. |
| `minervaAccountControlFBlock` | 0 | Deployed accounts' control records are consensus-checked for native transactions (rotation revokes the old key). |
| `minervaEmissionFBlock` | 0 | Block reward comes from `blockReward` and uncles earn nothing. |
| `blockReward` | 1 MRV at block 0, halving every 10,500,000 blocks, zero from halving 60 | The whitepaper schedule, exact; total scheduled issuance 21,000,000 MRV. |
| `disposalBlock` | 0 | Difficulty bomb removed. |
| `eip3651FBlock`, `eip3855FBlock`, `eip3860FBlock` | 0 | Shanghai EVM features on PoW (PUSH0, warm coinbase, initcode limit), as Ethereum Classic's Spiral did. No withdrawals, no blobs. |

System contracts are installed by `scripts/devnet/install-system-contracts.mjs`:

| Address | Contract |
|---|---|
| `0x...0201` | SecurityModeRegistry |
| `0x...0202` | AccountReadinessRegistry |
| `0x...0203` | MinervaAccountFactory |
| `0x...0204` | AccountControlRegistry (node-readable; layout pinned by tests) |
| `0x...4D00` | ML-DSA-65 verifier precompile (not a contract; in the node) |

The devnet PQ account (seed `0x5151...51`, zero salt) is `0x1D0C9caeE2B5fe85896574ecC6C2095eBEa2DB0D`
and is prefunded with 1,000,000 MRV. It is also the default miner reward recipient.

Run:

```sh
pnpm coregeth:build
MINERVA_NETWORK=minerva-devnet pnpm devnet:start
pnpm devnet:health
pnpm devnet:pq-native-raw-smoke   # native MinervaPQTxV1 from the prefunded account
pnpm devnet:pq-smoke              # fund, deploy through the factory, executePQ
pnpm devnet:stop
```

`minerva-devnet` is the default profile for the devnet scripts. The legacy
`devnet` and `testnet` profiles are the Minerva genesis files; they predate the
Minerva protocol and do not run on this node.
