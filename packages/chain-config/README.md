# @minervaquantum/chain-config

Shared Minerva chain metadata for wallets, apps, services, explorers, and SDK consumers.

## Networks

| Network | Chain ID | RPC | Explorer |
| --- | --- | --- | --- |
| Minerva mainnet (`mainnet`) | 77139 | `https://mainnet.minervachain.org/rpc` | `https://mainnet.minervachain.org/explorer` |
| Minerva testnet (`testnet`) | 77138 | `https://testnet.minervachain.org/rpc` | `https://testnet.minervachain.org/explorer` |

The mainnet has no faucet. The testnet faucet is at `https://testnet.minervachain.org`.
PQ accounts derive the same address on both networks.

## Install

```sh
npm install @minervaquantum/chain-config
```

```ts
import {
  minervaMainnet,
  minervaTestnet,
  MINERVA_MAINNET_RPC_URL,
  MINERVA_MAINNET_GENESIS_HASH,
  walletAddEthereumChainParams,
} from "@minervaquantum/chain-config";

console.log(minervaMainnet.chainId); // 77139
console.log(MINERVA_MAINNET_RPC_URL);
console.log(MINERVA_MAINNET_GENESIS_HASH);
console.log(walletAddEthereumChainParams(minervaMainnet));

console.log(minervaTestnet.chainId); // 77138
```

`getConfiguredMinervaNetwork("mainnet")` and `getMinervaNetworkByChainId(77139)` resolve the same
config; `MINERVA_NETWORK=mainnet` selects it in services that read the environment.

This package contains public network metadata only. Do not place production private keys, RPC secrets, server credentials, or deployer material here.

The package still exports known deterministic devnet compatibility keys for older local tooling. Those exports are deprecated and devnet-only; never use them on public testnet, mainnet, production services, or wallet flows.
