// Writes test-vectors/mhl1.json: shared with the Go implementation in the node.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { keccak256, stringToHex } from "viem";
import { generateMHL1KeyPair, mhl1Trace, signMHL1, verifyMHL1, type Hex } from "../src/index.js";

const context = "MINERVA_PQ_TX_V1";
const seed = keccak256(stringToHex("MHL1 test vector seed"));
const { publicKey } = generateMHL1KeyPair(seed);
const indices = [0, 1, 255, 256, 4095, 65535];
const cases = indices.map((idx) => {
  const message = keccak256(stringToHex(`mhl1 message ${idx}`)) as Hex;
  const signature = signMHL1(message, seed, idx, { context });
  if (!verifyMHL1(signature, message, publicKey, { context })) throw new Error(`vector ${idx} does not verify`);
  return { idx, message, signature };
});
const trace = mhl1Trace(cases[0].message, seed, 0, { context });
const out = {
  scheme: "MHL-1",
  spec: "docs/architecture/hash-ladder-accounts.md section 1",
  parameters: { n: 32, w: 16, len: 67, d: 2, h: 16, hash: "keccak256" },
  context,
  seed,
  skSeed: trace.skSeed,
  pkSeed: trace.pkSeed,
  root: trace.root,
  publicKey,
  intermediate_idx0: {
    d0: trace.d0,
    digits0: trace.digits0,
    leaf0: trace.leaf0,
    r0: trace.r0,
    digits1: trace.digits1,
    leaf1: trace.leaf1,
  },
  cases,
};
const path = resolve(import.meta.dirname, "../test-vectors/mhl1.json");
writeFileSync(path, JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${path}`);
