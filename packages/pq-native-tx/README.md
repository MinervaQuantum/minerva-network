# @minervaquantum/pq-native-tx

Minerva PQ-native transaction helpers for developer tools, wallets, and backend services.

## Install

```sh
npm install @minervaquantum/pq-native-tx viem
```

```ts
import {
  generateMLDSA65KeyPair,
  deriveMinervaPQAccountAddress,
  signMinervaPQTxV1,
} from "@minervaquantum/pq-native-tx";

const keyPair = generateMLDSA65KeyPair();
const from = deriveMinervaPQAccountAddress(keyPair.publicKey);

const signed = signMinervaPQTxV1({
  chainId: 77139, // Minerva mainnet; 77138 for the testnet
  nonce: 0n,
  gasTipCap: 1_000_000_000n,
  gasFeeCap: 2_000_000_000n,
  gas: 21_000n,
  to: "0x0000000000000000000000000000000000000000",
  value: 0n,
  data: "0x",
  pqPublicKey: keyPair.publicKey,
  pqPrivateKey: keyPair.privateKey,
});

console.log(from, signed.rawTransaction);
```

Keep private keys and PQ seeds outside source control. This package exposes primitives; applications remain responsible for key storage, user consent, transaction simulation, and policy checks.
