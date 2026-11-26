# @minerva/chain-config

Shared Minerva chain metadata for wallets, apps, services, faucets, explorers, and SDK consumers.

```ts
import { minervaTestnet, walletAddEthereumChainParams } from "@minerva/chain-config";

console.log(minervaTestnet.chainId);
console.log(minervaTestnet.rpcUrls[0]);
console.log(walletAddEthereumChainParams(minervaTestnet));
```

This package contains public network metadata only. Do not place production private keys, RPC secrets, server credentials, or deployer material here.

The package still exports known deterministic devnet compatibility keys for older local tooling. Those exports are deprecated and devnet-only; never use them on public testnet, mainnet, production services, or wallet flows.
