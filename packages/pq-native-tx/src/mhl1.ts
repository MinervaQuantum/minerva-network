/**
 * MHL-1: Minerva hash-ladder signatures.
 *
 * XMSS^MT (RFC 8391 structure) with keccak256 and the "simple" tweakable-hash
 * instantiation of SPHINCS+. Specification: docs/architecture/hash-ladder-accounts.md
 * section 1. Parameters are fixed and part of the algorithm id:
 *
 *   n = 32, w = 16, len = 64 + 3 = 67, d = 2 layers, h = 16 (8 per layer),
 *   capacity 65,536 signatures per key.
 *
 * Everything is deterministic: the same seed, index and message give the same
 * signature. Index safety (never signing two messages with one leaf) is not
 * enforced here; on Minerva the node binds the leaf index to the account nonce.
 */
import { keccak_256 } from "@noble/hashes/sha3.js";
import type { Hex } from "viem";

export const MINERVA_PQ_ALGORITHM_HASH_LADDER_1 = 2;

export const MHL1_N = 32;
export const MHL1_W = 16;
export const MHL1_LEN1 = 64;
export const MHL1_LEN2 = 3;
export const MHL1_LEN = MHL1_LEN1 + MHL1_LEN2; // 67
export const MHL1_LAYERS = 2;
export const MHL1_TREE_HEIGHT = 8; // h' per layer
export const MHL1_HEIGHT = MHL1_LAYERS * MHL1_TREE_HEIGHT; // 16
export const MHL1_CAPACITY = 1 << MHL1_HEIGHT; // 65,536
export const MHL1_SEED_BYTES = 32;
export const MHL1_PUBLIC_KEY_BYTES = 64; // PKseed || root
const WOTS_BYTES = MHL1_LEN * MHL1_N; // 2,144
const AUTH_BYTES = MHL1_TREE_HEIGHT * MHL1_N; // 256
const LAYER_BYTES = WOTS_BYTES + AUTH_BYTES; // 2,400
export const MHL1_SIGNATURE_BYTES = 4 + MHL1_LAYERS * LAYER_BYTES; // 4,804

/** Same ASCII context the ML-DSA-65 native path uses (MINERVA_PQ_TX_CONTEXT in index.ts). */
const MHL1_DEFAULT_CONTEXT = "MINERVA_PQ_TX_V1";

// ADRS types (RFC 8391 / SPHINCS+ numbering as fixed by the spec).
const ADRS_WOTS_HASH = 0;
const ADRS_WOTS_PK = 1;
const ADRS_TREE = 2;
const ADRS_WOTS_PRF = 5;

export interface MHL1KeyPair {
  /** PKseed || root, 64 bytes. */
  publicKey: Hex;
  /** The 32-byte master seed; the only secret. */
  seed: Hex;
}

export interface MHL1SignOptions {
  /** ASCII string or raw bytes mixed into Hmsg; defaults to MINERVA_PQ_TX_V1. */
  context?: string | Uint8Array;
}

// ---------------------------------------------------------------- byte helpers

function bytesToHex(bytes: Uint8Array): Hex {
  let out = "0x";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out as Hex;
}

function hexToBytes(hex: Hex, label: string): Uint8Array {
  if (typeof hex !== "string" || !hex.startsWith("0x")) throw new Error(`${label} must start with 0x`);
  const value = hex.slice(2);
  if (value.length % 2 !== 0) throw new Error(`${label} must have an even number of hex characters`);
  if (!/^[0-9a-fA-F]*$/.test(value)) throw new Error(`${label} contains non-hex characters`);
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function toBytes(value: Hex | Uint8Array, label: string): Uint8Array {
  return typeof value === "string" ? hexToBytes(value, label) : value;
}

function asciiBytes(value: string): Uint8Array {
  const out = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code > 0x7f) throw new Error("MHL-1 context must be ASCII");
    out[i] = code;
  }
  return out;
}

function contextBytes(context: string | Uint8Array = MHL1_DEFAULT_CONTEXT): Uint8Array {
  const bytes = typeof context === "string" ? asciiBytes(context) : context;
  if (bytes.length > 255) throw new Error("MHL-1 context must be at most 255 bytes");
  return bytes;
}

function utf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function concat(...parts: Uint8Array[]): Uint8Array {
  let length = 0;
  for (const p of parts) length += p.length;
  const out = new Uint8Array(length);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// ---------------------------------------------------------------- ADRS

/**
 * 32-byte address: layer (4) || tree (12) || type (4) || keypair (4) ||
 * chain-or-treeHeight (4) || hash-or-treeIndex (4), all big-endian.
 * The tree index fits in 4 bytes here (at most 255), so it occupies the last
 * four of the twelve tree bytes; the other eight are zero.
 */
class Adrs {
  readonly bytes = new Uint8Array(32);
  private readonly view = new DataView(this.bytes.buffer);

  setLayer(layer: number) {
    this.view.setUint32(0, layer);
  }
  setTree(tree: number) {
    this.view.setUint32(4, 0);
    this.view.setUint32(8, 0);
    this.view.setUint32(12, tree);
  }
  setType(type: number) {
    this.view.setUint32(16, type);
    // RFC 8391 resets the type-specific words when the type changes.
    this.view.setUint32(20, 0);
    this.view.setUint32(24, 0);
    this.view.setUint32(28, 0);
  }
  setKeyPair(keypair: number) {
    this.view.setUint32(20, keypair);
  }
  /** Chain index for WOTS addresses, tree height for TREE addresses. */
  setChain(chain: number) {
    this.view.setUint32(24, chain);
  }
  setTreeHeight(height: number) {
    this.view.setUint32(24, height);
  }
  /** Hash index for WOTS_HASH addresses, tree index for TREE addresses. */
  setHash(hash: number) {
    this.view.setUint32(28, hash);
  }
  setTreeIndex(index: number) {
    this.view.setUint32(28, index);
  }
}

// ---------------------------------------------------------------- hash functions

/** F(PKseed, ADRS, M) = keccak256(PKseed || ADRS || M), M 32 bytes. */
function hashF(pkSeed: Uint8Array, adrs: Adrs, m: Uint8Array, buf: Uint8Array): Uint8Array {
  buf.set(pkSeed, 0);
  buf.set(adrs.bytes, 32);
  buf.set(m, 64);
  return keccak_256(buf);
}

/** H(PKseed, ADRS, L || R) = keccak256(PKseed || ADRS || L || R). */
function hashH(pkSeed: Uint8Array, adrs: Adrs, left: Uint8Array, right: Uint8Array): Uint8Array {
  const buf = new Uint8Array(128);
  buf.set(pkSeed, 0);
  buf.set(adrs.bytes, 32);
  buf.set(left, 64);
  buf.set(right, 96);
  return keccak_256(buf);
}

/** T(PKseed, ADRS, M) = keccak256(PKseed || ADRS || M), M = 67 x 32 bytes. */
function hashT(pkSeed: Uint8Array, adrs: Adrs, m: Uint8Array): Uint8Array {
  const buf = new Uint8Array(64 + m.length);
  buf.set(pkSeed, 0);
  buf.set(adrs.bytes, 32);
  buf.set(m, 64);
  return keccak_256(buf);
}

/** PRF(SKseed, ADRS) = keccak256(SKseed || ADRS). */
function hashPRF(skSeed: Uint8Array, adrs: Adrs): Uint8Array {
  const buf = new Uint8Array(64);
  buf.set(skSeed, 0);
  buf.set(adrs.bytes, 32);
  return keccak_256(buf);
}

/** Hmsg(ctx, PKseed, root, M) = keccak256(byte(len(ctx)) || ctx || PKseed || root || M). */
function hashMsg(ctx: Uint8Array, pkSeed: Uint8Array, root: Uint8Array, message: Uint8Array): Uint8Array {
  return keccak_256(concat(new Uint8Array([ctx.length]), ctx, pkSeed, root, message));
}

// ---------------------------------------------------------------- WOTS+

/**
 * base_w of the 32-byte digest (64 nibbles, high nibble first) followed by the
 * checksum: csum = sum(15 - digit) <= 960, shifted left by 4 so its 12 bits sit
 * at the top of two bytes, then the first three nibbles of those two bytes
 * (RFC 8391 section 3.1.5 with len2 = 3).
 */
function messageDigits(digest: Uint8Array): Uint8Array {
  const digits = new Uint8Array(MHL1_LEN);
  let csum = 0;
  for (let i = 0; i < MHL1_N; i++) {
    const hi = digest[i] >> 4;
    const lo = digest[i] & 0x0f;
    digits[2 * i] = hi;
    digits[2 * i + 1] = lo;
    csum += (MHL1_W - 1 - hi) + (MHL1_W - 1 - lo);
  }
  csum <<= 4;
  digits[MHL1_LEN1] = (csum >> 12) & 0x0f;
  digits[MHL1_LEN1 + 1] = (csum >> 8) & 0x0f;
  digits[MHL1_LEN1 + 2] = (csum >> 4) & 0x0f;
  return digits;
}

/** chain(X, start, steps): ADRS.type = WOTS_HASH, ADRS.hash = j for each step. */
function chain(
  pkSeed: Uint8Array,
  adrs: Adrs,
  x: Uint8Array,
  start: number,
  steps: number,
  buf: Uint8Array,
): Uint8Array {
  let out = x;
  for (let j = start; j < start + steps; j++) {
    adrs.setHash(j);
    out = hashF(pkSeed, adrs, out, buf);
  }
  return out;
}

interface Position {
  layer: number;
  tree: number;
  keypair: number;
}

function wotsAdrs(position: Position, type: number): Adrs {
  const adrs = new Adrs();
  adrs.setLayer(position.layer);
  adrs.setTree(position.tree);
  adrs.setType(type);
  adrs.setKeyPair(position.keypair);
  return adrs;
}

/** Secret chain start i: PRF(SKseed, ADRS{type = WOTS_PRF, keypair, chain = i, hash = 0}). */
function wotsSecret(skSeed: Uint8Array, position: Position, i: number): Uint8Array {
  const adrs = wotsAdrs(position, ADRS_WOTS_PRF);
  adrs.setChain(i);
  adrs.setHash(0);
  return hashPRF(skSeed, adrs);
}

/** Compressed WOTS public key: T(PKseed, ADRS{type = WOTS_PK, keypair}, pk_0 || ... || pk_66). */
function compress(pkSeed: Uint8Array, position: Position, pks: Uint8Array): Uint8Array {
  return hashT(pkSeed, wotsAdrs(position, ADRS_WOTS_PK), pks);
}

/** Leaf of a keypair: all 67 chains run to the end, then compressed. */
function wotsLeaf(skSeed: Uint8Array, pkSeed: Uint8Array, position: Position): Uint8Array {
  const pks = new Uint8Array(WOTS_BYTES);
  const adrs = wotsAdrs(position, ADRS_WOTS_HASH);
  const buf = new Uint8Array(96);
  for (let i = 0; i < MHL1_LEN; i++) {
    adrs.setChain(i);
    pks.set(chain(pkSeed, adrs, wotsSecret(skSeed, position, i), 0, MHL1_W - 1, buf), i * MHL1_N);
  }
  return compress(pkSeed, position, pks);
}

/** sig_i = chain(sk_i, 0, digit_i). */
function wotsSign(skSeed: Uint8Array, pkSeed: Uint8Array, position: Position, digits: Uint8Array): Uint8Array {
  const sig = new Uint8Array(WOTS_BYTES);
  const adrs = wotsAdrs(position, ADRS_WOTS_HASH);
  const buf = new Uint8Array(96);
  for (let i = 0; i < MHL1_LEN; i++) {
    adrs.setChain(i);
    sig.set(chain(pkSeed, adrs, wotsSecret(skSeed, position, i), 0, digits[i], buf), i * MHL1_N);
  }
  return sig;
}

/** pk_i = chain(sig_i, digit_i, 15 - digit_i), then compressed. */
function wotsLeafFromSignature(pkSeed: Uint8Array, position: Position, digits: Uint8Array, sig: Uint8Array): Uint8Array {
  const pks = new Uint8Array(WOTS_BYTES);
  const adrs = wotsAdrs(position, ADRS_WOTS_HASH);
  const buf = new Uint8Array(96);
  for (let i = 0; i < MHL1_LEN; i++) {
    adrs.setChain(i);
    const part = sig.subarray(i * MHL1_N, (i + 1) * MHL1_N);
    pks.set(chain(pkSeed, adrs, part, digits[i], MHL1_W - 1 - digits[i], buf), i * MHL1_N);
  }
  return compress(pkSeed, position, pks);
}

// ---------------------------------------------------------------- trees

interface Tree {
  /** levels[z][x]: node at height z, index x; levels[0] are the 256 leaves. */
  levels: Uint8Array[][];
}

function treeNodeAdrs(layer: number, tree: number, height: number, index: number): Adrs {
  const adrs = new Adrs();
  adrs.setLayer(layer);
  adrs.setTree(tree);
  adrs.setType(ADRS_TREE);
  adrs.setTreeHeight(height);
  adrs.setTreeIndex(index);
  return adrs;
}

function buildTree(skSeed: Uint8Array, pkSeed: Uint8Array, layer: number, tree: number): Tree {
  const leaves: Uint8Array[] = new Array(1 << MHL1_TREE_HEIGHT);
  for (let k = 0; k < leaves.length; k++) leaves[k] = wotsLeaf(skSeed, pkSeed, { layer, tree, keypair: k });
  const levels: Uint8Array[][] = [leaves];
  for (let z = 1; z <= MHL1_TREE_HEIGHT; z++) {
    const below = levels[z - 1];
    const level: Uint8Array[] = new Array(below.length / 2);
    for (let x = 0; x < level.length; x++) {
      level[x] = hashH(pkSeed, treeNodeAdrs(layer, tree, z, x), below[2 * x], below[2 * x + 1]);
    }
    levels.push(level);
  }
  return { levels };
}

function authPath(tree: Tree, leaf: number): Uint8Array {
  const out = new Uint8Array(AUTH_BYTES);
  for (let z = 0; z < MHL1_TREE_HEIGHT; z++) {
    out.set(tree.levels[z][(leaf >> z) ^ 1], z * MHL1_N);
  }
  return out;
}

function rootFromAuth(pkSeed: Uint8Array, layer: number, tree: number, leafIndex: number, leaf: Uint8Array, auth: Uint8Array): Uint8Array {
  let node = leaf;
  for (let z = 0; z < MHL1_TREE_HEIGHT; z++) {
    const sibling = auth.subarray(z * MHL1_N, (z + 1) * MHL1_N);
    const adrs = treeNodeAdrs(layer, tree, z + 1, leafIndex >> (z + 1));
    node = (leafIndex >> z) & 1 ? hashH(pkSeed, adrs, sibling, node) : hashH(pkSeed, adrs, node, sibling);
  }
  return node;
}

// ---------------------------------------------------------------- key derivation and caches

function deriveSeeds(seed: Uint8Array): { skSeed: Uint8Array; pkSeed: Uint8Array } {
  if (seed.length !== MHL1_SEED_BYTES) throw new Error(`MHL-1 seed must be ${MHL1_SEED_BYTES} bytes, got ${seed.length}`);
  return {
    skSeed: keccak_256(concat(utf8("MHL1-SK"), seed)),
    pkSeed: keccak_256(concat(utf8("MHL1-PK"), seed)),
  };
}

/** Built trees are pure functions of the seed; keep the last few so repeated signing is fast. */
const TREE_CACHE_LIMIT = 8;
const treeCache = new Map<string, Tree>();

function cachedTree(skSeed: Uint8Array, pkSeed: Uint8Array, layer: number, tree: number): Tree {
  const key = `${bytesToHex(skSeed)}:${layer}:${tree}`;
  const hit = treeCache.get(key);
  if (hit) return hit;
  const built = buildTree(skSeed, pkSeed, layer, tree);
  if (treeCache.size >= TREE_CACHE_LIMIT) treeCache.delete(treeCache.keys().next().value as string);
  treeCache.set(key, built);
  return built;
}

// ---------------------------------------------------------------- public API

/** Derives the public key PKseed || root from a 32-byte master seed (about 260,000 keccak calls). */
export function generateMHL1KeyPair(seed: Hex | Uint8Array): MHL1KeyPair {
  const seedBytes = toBytes(seed, "seed");
  const { skSeed, pkSeed } = deriveSeeds(seedBytes);
  const top = cachedTree(skSeed, pkSeed, MHL1_LAYERS - 1, 0);
  const root = top.levels[MHL1_TREE_HEIGHT][0];
  return { publicKey: bytesToHex(concat(pkSeed, root)), seed: bytesToHex(seedBytes) };
}

/**
 * Signs `message` with leaf `idx` (0 <= idx < 65,536). The caller must never reuse
 * an index for a different message; on Minerva the node derives it from the nonce.
 */
export function signMHL1(message: Hex | Uint8Array, seed: Hex | Uint8Array, idx: number, options: MHL1SignOptions = {}): Hex {
  if (!Number.isInteger(idx) || idx < 0 || idx >= MHL1_CAPACITY) {
    throw new Error(`MHL-1 leaf index must be an integer in [0, ${MHL1_CAPACITY}), got ${idx}`);
  }
  const msg = toBytes(message, "message");
  const ctx = contextBytes(options.context);
  const { skSeed, pkSeed } = deriveSeeds(toBytes(seed, "seed"));

  const top = cachedTree(skSeed, pkSeed, 1, 0);
  const root = top.levels[MHL1_TREE_HEIGHT][0];

  const t0 = idx >> MHL1_TREE_HEIGHT;
  const k0 = idx & ((1 << MHL1_TREE_HEIGHT) - 1);
  const bottom = cachedTree(skSeed, pkSeed, 0, t0);

  const d0 = hashMsg(ctx, pkSeed, root, msg);
  const wots0 = wotsSign(skSeed, pkSeed, { layer: 0, tree: t0, keypair: k0 }, messageDigits(d0));
  const auth0 = authPath(bottom, k0);
  const r0 = bottom.levels[MHL1_TREE_HEIGHT][0];

  // Layer 1 signs r0 directly: it is already 32 bytes, no Hmsg.
  const k1 = t0;
  const wots1 = wotsSign(skSeed, pkSeed, { layer: 1, tree: 0, keypair: k1 }, messageDigits(r0));
  const auth1 = authPath(top, k1);

  const sig = new Uint8Array(MHL1_SIGNATURE_BYTES);
  new DataView(sig.buffer).setUint32(0, idx);
  sig.set(wots0, 4);
  sig.set(auth0, 4 + WOTS_BYTES);
  sig.set(wots1, 4 + LAYER_BYTES);
  sig.set(auth1, 4 + LAYER_BYTES + WOTS_BYTES);
  return bytesToHex(sig);
}

/** Verifies an MHL-1 signature; any malformed input returns false rather than throwing. */
export function verifyMHL1(
  signature: Hex | Uint8Array,
  message: Hex | Uint8Array,
  publicKey: Hex | Uint8Array,
  options: MHL1SignOptions = {},
): boolean {
  let sig: Uint8Array;
  let msg: Uint8Array;
  let pk: Uint8Array;
  let ctx: Uint8Array;
  try {
    sig = toBytes(signature, "signature");
    msg = toBytes(message, "message");
    pk = toBytes(publicKey, "publicKey");
    ctx = contextBytes(options.context);
  } catch {
    return false;
  }
  if (sig.length !== MHL1_SIGNATURE_BYTES || pk.length !== MHL1_PUBLIC_KEY_BYTES) return false;

  const idx = new DataView(sig.buffer, sig.byteOffset).getUint32(0);
  if (idx >= MHL1_CAPACITY) return false;
  const pkSeed = pk.subarray(0, MHL1_N);
  const root = pk.subarray(MHL1_N, MHL1_PUBLIC_KEY_BYTES);
  const t0 = idx >> MHL1_TREE_HEIGHT;
  const k0 = idx & ((1 << MHL1_TREE_HEIGHT) - 1);

  const wots0 = sig.subarray(4, 4 + WOTS_BYTES);
  const auth0 = sig.subarray(4 + WOTS_BYTES, 4 + LAYER_BYTES);
  const wots1 = sig.subarray(4 + LAYER_BYTES, 4 + LAYER_BYTES + WOTS_BYTES);
  const auth1 = sig.subarray(4 + LAYER_BYTES + WOTS_BYTES, MHL1_SIGNATURE_BYTES);

  const d0 = hashMsg(ctx, pkSeed, root, msg);
  const leaf0 = wotsLeafFromSignature(pkSeed, { layer: 0, tree: t0, keypair: k0 }, messageDigits(d0), wots0);
  const r0 = rootFromAuth(pkSeed, 0, t0, k0, leaf0, auth0);

  const k1 = t0;
  const leaf1 = wotsLeafFromSignature(pkSeed, { layer: 1, tree: 0, keypair: k1 }, messageDigits(r0), wots1);
  const r1 = rootFromAuth(pkSeed, 1, 0, k1, leaf1, auth1);
  return equalBytes(r1, root);
}

/** Intermediate values for test vectors and cross-implementation debugging. */
export function mhl1Trace(message: Hex | Uint8Array, seed: Hex | Uint8Array, idx: number, options: MHL1SignOptions = {}) {
  const msg = toBytes(message, "message");
  const ctx = contextBytes(options.context);
  const { skSeed, pkSeed } = deriveSeeds(toBytes(seed, "seed"));
  const top = cachedTree(skSeed, pkSeed, 1, 0);
  const root = top.levels[MHL1_TREE_HEIGHT][0];
  const t0 = idx >> MHL1_TREE_HEIGHT;
  const k0 = idx & ((1 << MHL1_TREE_HEIGHT) - 1);
  const bottom = cachedTree(skSeed, pkSeed, 0, t0);
  const d0 = hashMsg(ctx, pkSeed, root, msg);
  return {
    skSeed: bytesToHex(skSeed),
    pkSeed: bytesToHex(pkSeed),
    root: bytesToHex(root),
    d0: bytesToHex(d0),
    digits0: Array.from(messageDigits(d0)),
    leaf0: bytesToHex(bottom.levels[0][k0]),
    r0: bytesToHex(bottom.levels[MHL1_TREE_HEIGHT][0]),
    digits1: Array.from(messageDigits(bottom.levels[MHL1_TREE_HEIGHT][0])),
    leaf1: bytesToHex(top.levels[0][t0]),
  };
}
