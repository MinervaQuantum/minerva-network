# @minervaquantum/sdk

Official TypeScript SDK for Minerva developers.

## Install

```sh
npm install @minervaquantum/sdk viem
# or
pnpm add @minervaquantum/sdk viem
```

ESM only, Node 20 or newer. `@minervaquantum/chain-config` and `@minervaquantum/pq-native-tx` come with it;
install them directly when an app needs only chain metadata or only raw PQ signing.

The SDK exposes Minerva network metadata, standard JSON-RPC helpers, MRV balance reads,
Minerva account status reads, and PQ-native transaction helpers. It intentionally does
not include private keys, server env files, faucet seeds, relayer secrets, or network
launch artifacts.

## Networks

| Network | `networkName` | Chain ID | RPC |
| --- | --- | --- | --- |
| Minerva mainnet | `"mainnet"` | 77139 | `https://mainnet.minervachain.org/rpc` |
| Minerva testnet | `"testnet"` | 77138 | `https://testnet.minervachain.org/rpc` |

Pass `networkName: "mainnet"` to `createMinervaClient` for the mainnet. A client created
without `networkName` still targets the testnet in this release. The mainnet endpoint
constants (`MINERVA_MAINNET_RPC_URL`, `MINERVA_MAINNET_EXPLORER_URL`,
`MINERVA_MAINNET_GENESIS_HASH`, ...) are re-exported from `@minervaquantum/chain-config`.

```ts
import {
  createMinervaClient,
  createPQAccount,
  getMrvBalance,
  sendPQTransaction,
} from "@minervaquantum/sdk";

const client = createMinervaClient({ networkName: "mainnet" }); // or "testnet"

const account = createPQAccount();
const balance = await getMrvBalance(client, account.address);

const txHash = await sendPQTransaction(client, {
  nonce: await client.getTransactionCount(account.address),
  gasTipCap: 1_000_000_000n,
  gasFeeCap: 2_000_000_000n,
  gas: 21_000n,
  to: "0x000000000000000000000000000000000000dEaD",
  value: 1_000_000_000_000_000_000n,
  pqPublicKey: account.publicKey,
  pqPrivateKey: account.privateKey,
});

console.log(balance, txHash);
```

Default application flows should use Minerva PQ accounts. Legacy EOA compatibility
should be labeled clearly by wallets and apps.
