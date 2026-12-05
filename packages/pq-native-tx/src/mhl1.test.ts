import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { keccak256, stringToHex } from "viem";
import {
  MHL1_CAPACITY,
  MHL1_PUBLIC_KEY_BYTES,
  MHL1_SIGNATURE_BYTES,
  MINERVA_PQ_ALGORITHM_HASH_LADDER_1,
  MINERVA_PQ_TX_CONTEXT,
  generateMHL1KeyPair,
  signMHL1,
  verifyMHL1,
  type Hex,
} from "./index.js";

assert.equal(MINERVA_PQ_ALGORITHM_HASH_LADDER_1, 2);
assert.equal(MHL1_PUBLIC_KEY_BYTES, 64);
assert.equal(MHL1_SIGNATURE_BYTES, 4804);
assert.equal(MHL1_CAPACITY, 65536);

const seed = ("0x" + "5a".repeat(32)) as Hex;
const message = keccak256(stringToHex("hello minerva"));

let t = performance.now();
const kp = generateMHL1KeyPair(seed);
const keygenMs = performance.now() - t;
assert.equal(kp.publicKey.length, 2 + 2 * 64);
assert.equal(kp.seed, seed);
assert.deepEqual(generateMHL1KeyPair(seed), kp, "keygen is deterministic");

const timings: string[] = [`keygen ${keygenMs.toFixed(0)} ms`];
for (const idx of [0, 255, 256, 65535]) {
  t = performance.now();
  const sig = signMHL1(message, seed, idx);
  const signMs = performance.now() - t;
  assert.equal((sig.length - 2) / 2, MHL1_SIGNATURE_BYTES);
  t = performance.now();
  assert.equal(verifyMHL1(sig, message, kp.publicKey), true, `round trip idx ${idx}`);
  const verifyMs = performance.now() - t;
  timings.push(`idx ${idx}: sign ${signMs.toFixed(0)} ms (first tree build included for new trees), verify ${verifyMs.toFixed(1)} ms`);
  assert.equal(signMHL1(message, seed, idx), sig, "signing is deterministic");

  // Tampered message.
  assert.equal(verifyMHL1(sig, keccak256(stringToHex("hello minervb")), kp.publicKey), false, "tampered message");
  // Tampered signature bytes: the index, a WOTS chain value, an auth node of each layer.
  const bytes = Buffer.from(sig.slice(2), "hex");
  for (const pos of [3, 4, 4 + 2144, 4 + 2400, 4 + 2400 + 2144, MHL1_SIGNATURE_BYTES - 1]) {
    const bad = Buffer.from(bytes);
    bad[pos] ^= 0x01;
    assert.equal(verifyMHL1(("0x" + bad.toString("hex")) as Hex, message, kp.publicKey), false, `tampered byte ${pos}`);
  }
  // Wrong context, wrong key.
  assert.equal(verifyMHL1(sig, message, kp.publicKey, { context: "OTHER" }), false, "wrong context");
  assert.equal(verifyMHL1(sig, message, generateMHL1KeyPair(("0x" + "5b".repeat(32)) as Hex).publicKey), false, "wrong key");
}

// Default context equals the native transaction context.
{
  const sig = signMHL1(message, seed, 7, { context: MINERVA_PQ_TX_CONTEXT });
  assert.equal(sig, signMHL1(message, seed, 7), "default context is MINERVA_PQ_TX_V1");
}

// Index range and malformed inputs.
assert.throws(() => signMHL1(message, seed, -1), /leaf index/);
assert.throws(() => signMHL1(message, seed, MHL1_CAPACITY), /leaf index/);
assert.throws(() => signMHL1(message, seed, 1.5), /leaf index/);
assert.throws(() => signMHL1(message, "0x1234", 0), /seed must be 32 bytes/);
{
  const sig = signMHL1(message, seed, 1);
  const bytes = Buffer.from(sig.slice(2), "hex");
  bytes.writeUInt32BE(MHL1_CAPACITY, 0); // idx out of range in an otherwise well-formed signature
  assert.equal(verifyMHL1(("0x" + bytes.toString("hex")) as Hex, message, kp.publicKey), false, "idx out of range");
  assert.equal(verifyMHL1(sig.slice(0, -2) as Hex, message, kp.publicKey), false, "short signature");
  assert.equal(verifyMHL1((sig + "00") as Hex, message, kp.publicKey), false, "long signature");
  assert.equal(verifyMHL1(sig, message, kp.publicKey.slice(0, -2) as Hex), false, "short public key");
  assert.equal(verifyMHL1("0xzz" as Hex, message, kp.publicKey), false, "non-hex signature");
}

// Shared vectors (also consumed by the Go implementation).
{
  const vectors = JSON.parse(readFileSync(resolve(import.meta.dirname, "../test-vectors/mhl1.json"), "utf8")) as {
    context: string;
    seed: Hex;
    publicKey: Hex;
    cases: { idx: number; message: Hex; signature: Hex }[];
  };
  assert.equal(vectors.seed, keccak256(stringToHex("MHL1 test vector seed")));
  assert.equal(generateMHL1KeyPair(vectors.seed).publicKey, vectors.publicKey, "vector public key");
  for (const c of vectors.cases) {
    assert.equal(c.message, keccak256(stringToHex(`mhl1 message ${c.idx}`)));
    assert.equal(signMHL1(c.message, vectors.seed, c.idx, { context: vectors.context }), c.signature, `vector signature idx ${c.idx}`);
    assert.equal(verifyMHL1(c.signature, c.message, vectors.publicKey, { context: vectors.context }), true, `vector verifies idx ${c.idx}`);
  }
}

console.log("MHL-1 tests passed");
for (const line of timings) console.log("  " + line);

// Algorithm-2 transactions: the SDK refuses what the node would reject, before signing.
{
  const { keccak256: k, stringToHex: s } = await import("viem");
  const sdk = await import("./index.js");
  const seed = k(s("sdk refusal tests"));
  const key = sdk.mhl1AccountKey(seed, 5);
  const base = { chainId: 77137, gasTipCap: 1, gasFeeCap: 1, gas: 50_000, to: "0x000000000000000000000000000000000000dEaD" as const,
    pqAlgorithm: sdk.MINERVA_PQ_ALGORITHM_HASH_LADDER_1, pqPublicKey: key, policyVersion: 1, account: "0x00000000000000000000000000000000000a11ce" as const };
  const throws = (f: () => unknown, re: RegExp, label: string) => {
    try { f(); } catch (e) { if (re.test(String((e as Error).message))) return; throw new Error(`${label}: wrong error ${(e as Error).message}`); }
    throw new Error(`${label}: did not throw`);
  };
  if (sdk.mhl1KeyStartNonce(key) !== 5n) throw new Error("startNonce round trip");
  throws(() => sdk.signMinervaPQTxV1({ ...base, nonce: 4, mhl1Seed: seed }), /below the key's startNonce/, "nonce below startNonce");
  throws(() => sdk.signMinervaPQTxV1({ ...base, nonce: 5, mhl1Seed: k(s("other seed")) }), /does not match/, "wrong seed");
  throws(() => sdk.signMinervaPQTxV1({ ...base, nonce: 5 + sdk.MHL1_CAPACITY, mhl1Seed: seed }), /exhausted/, "exhausted key");
  throws(() => sdk.signMinervaPQTxV1({ ...base, nonce: 5 }), /mhl1Seed is required/, "missing seed");
  const ok = sdk.signMinervaPQTxV1({ ...base, nonce: 7, mhl1Seed: seed });
  if (ok.signature.length !== 2 + 2 * sdk.MHL1_SIGNATURE_BYTES) throw new Error("signature length");
  if (parseInt(ok.signature.slice(2, 10), 16) !== 2) throw new Error("leaf index is not nonce - startNonce");
  console.log("MHL-1 transaction refusal tests passed");
}
