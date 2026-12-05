// Writes algorithm-2 native transactions signed by this SDK for the node's tests
// (core/testdata/hash-ladder-sdk-txs.json), so the wallet path and consensus are
// checked against each other byte for byte.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { keccak256, stringToHex } from "viem";
import {
  MINERVA_PQ_ALGORITHM_HASH_LADDER_1,
  deriveMinervaHashLadderAccountAddress,
  mhl1AccountKey,
  signMinervaPQTxV1,
} from "../src/index.js";

const seed = keccak256(stringToHex("minerva hash-ladder sdk vector seed"));
const target = "0x000000000000000000000000000000000000dEaD";
const base = { chainId: 77137, gasTipCap: 1, gasFeeCap: 1, gas: 50_000, to: target, value: 123n, pqAlgorithm: MINERVA_PQ_ALGORITHM_HASH_LADDER_1 } as const;

const initialKey = mhl1AccountKey(seed, 0);
const initialAccount = deriveMinervaHashLadderAccountAddress(initialKey);
const rotatedKey = mhl1AccountKey(keccak256(stringToHex("rotated")), 10);
const rotatedSeed = keccak256(stringToHex("rotated"));

const cases = [
  { name: "counterfactual initial key, nonce 0", nonce: 0, key: initialKey, seed, policyVersion: 0 },
  { name: "counterfactual initial key, nonce 3", nonce: 3, key: initialKey, seed, policyVersion: 0 },
  { name: "rotated key startNonce 10, nonce 12", nonce: 12, key: rotatedKey, seed: rotatedSeed, policyVersion: 1, account: initialAccount },
].map((c) => {
  const signed = signMinervaPQTxV1({ ...base, nonce: c.nonce, pqPublicKey: c.key, mhl1Seed: c.seed, policyVersion: c.policyVersion, account: c.account });
  return { name: c.name, account: signed.transaction.account, signingHash: signed.signingHash, rawTransaction: signed.rawTransaction };
});

const out = resolve(import.meta.dirname, "../../../clients/minerva-node/coregeth/core/testdata/hash-ladder-sdk-txs.json");
writeFileSync(out, JSON.stringify({ initialKey, initialAccount, cases }, null, 1) + "\n");
console.log(`wrote ${cases.length} transactions to ${out}`);
