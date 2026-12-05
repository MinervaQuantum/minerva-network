import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { concatHex, encodeAbiParameters, getAddress, http, keccak256, numberToHex, stringToHex, toRlp, type Hex } from "viem";
import {
  MINERVA_ACCOUNT_CREATION_CODE,
  MINERVA_ACCOUNT_FACTORY,
  MINERVA_ACCOUNT_READINESS_REGISTRY,
  MINERVA_SECURITY_MODE_REGISTRY,
} from "./system-contracts.js";
import {
  MHL1_CAPACITY,
  MHL1_PUBLIC_KEY_BYTES,
  MHL1_SIGNATURE_BYTES,
  MINERVA_PQ_ALGORITHM_HASH_LADDER_1,
  generateMHL1KeyPair,
  signMHL1,
} from "./mhl1.js";
import {
  MINERVA_HASH_LADDER_ACCOUNT_CREATION_CODE,
  MINERVA_HASH_LADDER_ACCOUNT_FACTORY,
} from "./hash-ladder-contracts.js";

export {
  MINERVA_ACCOUNT_CONTROL_REGISTRY,
  MINERVA_MIGRATION_RESERVE,
  MINERVA_ACCOUNT_CREATION_CODE,
  MINERVA_ACCOUNT_FACTORY,
  MINERVA_ACCOUNT_READINESS_REGISTRY,
  MINERVA_MLDSA65_PRECOMPILE,
  MINERVA_SECURITY_MODE_REGISTRY,
} from "./system-contracts.js";

export type { Hex };

export * from "./mhl1.js";
export * from "./hash-ladder-contracts.js";

/** MinervaPQTxV1 EIP-2718 type byte: 0x4D ("M"). 0x04 is EIP-7702 on Ethereum and is never used. */
export const MINERVA_PQ_TX_TYPE = 0x4d;
export const MINERVA_PQ_TX_TYPE_HEX = "0x4d" as const;
/** Constant signing-domain prefix and ML-DSA context (FIPS 204 ctx) for MinervaPQTxV1. Not signer-chosen. */
export const MINERVA_PQ_TX_CONTEXT = "MINERVA_PQ_TX_V1";
/** ML-DSA context used by the account contract (executePQ, rotatePQKey, isValidSignature). */
export const MINERVA_PQ_ACCOUNT_DOMAIN = "MINERVA_ACCOUNT_V1";
/** pqAlgorithm identifier for ML-DSA-65, the only algorithm MinervaPQTxV1 accepts. */
export const MINERVA_PQ_ALGORITHM_MLDSA65 = 1;
export const MINERVA_ZERO_HASH =
  "0x0000000000000000000000000000000000000000000000000000000000000000" as const;
export const MINERVA_DEVNET_PQ_SEED =
  "0x5151515151515151515151515151515151515151515151515151515151515151" as const;
export const ML_DSA_65_PUBLIC_KEY_BYTES = ml_dsa65.lengths.publicKey;
export const ML_DSA_65_SECRET_KEY_BYTES = ml_dsa65.lengths.secretKey;
export const ML_DSA_65_SIGNATURE_BYTES = ml_dsa65.lengths.signature;

export interface MLDSA65KeyPair {
  publicKey: Hex;
  privateKey: Hex;
}

export interface MLDSA65SignOptions {
  context?: string | Uint8Array;
  /**
   * Hedged signing (fresh randomness mixed into every signature, the FIPS 204
   * recommendation) is the default. Pass true only for reproducible test vectors:
   * deterministic signing makes fault attacks on the signing device easier.
   */
  deterministic?: boolean;
}

export interface MinervaPQAccessListEntry {
  address: Hex;
  storageKeys: readonly Hex[];
}

export type MinervaPQNumberish = bigint | number | string;

export interface MinervaPQTxV1Unsigned {
  chainId: MinervaPQNumberish;
  nonce: MinervaPQNumberish;
  gasTipCap: MinervaPQNumberish;
  gasFeeCap: MinervaPQNumberish;
  gas: MinervaPQNumberish;
  account?: Hex;
  factorySalt?: Hex;
  to?: Hex;
  value?: MinervaPQNumberish;
  data?: Hex;
  accessList?: readonly MinervaPQAccessListEntry[];
  pqPublicKey: Hex;
  /** Defaults to MINERVA_PQ_ALGORITHM_MLDSA65. */
  pqAlgorithm?: number;
  /** The account's control-policy version (0 before any rotation). Read it with minerva_getAccountControl. */
  policyVersion?: number;
}

export interface MinervaPQTxV1Signed extends MinervaPQTxV1Unsigned {
  pqSignature: Hex;
}

export interface MinervaPQTxV1SignRequest extends MinervaPQTxV1Unsigned {
  /** ML-DSA-65 secret key (algorithm 1). */
  pqPrivateKey?: Hex;
  /** MHL-1 master seed (algorithm 2). The leaf is derived from the nonce and the key's startNonce. */
  mhl1Seed?: Hex;
}

export interface MinervaPQTxV1SignResult {
  signingHash: Hex;
  signature: Hex;
  rawTransaction: Hex;
  transaction: MinervaPQTxV1Signed;
}

interface NormalizedMinervaPQTxV1 {
  chainId: bigint;
  nonce: bigint;
  gasTipCap: bigint;
  gasFeeCap: bigint;
  gas: bigint;
  account: Hex;
  factorySalt: Hex;
  to: Hex;
  value: bigint;
  data: Hex;
  accessList: readonly MinervaPQAccessListEntry[];
  pqPublicKey: Hex;
  pqAlgorithm: number;
  policyVersion: number;
  pqSignature?: Hex;
}

type RlpHex = Hex | readonly RlpHex[];

export function bytesToHex(bytes: Uint8Array): Hex {
  return `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function hexToBytes(hex: Hex, label = "hex"): Uint8Array {
  if (!hex.startsWith("0x")) throw new Error(`${label} must start with 0x`);
  const value = hex.slice(2);
  if (value.length % 2 !== 0) throw new Error(`${label} must have an even number of hex characters`);
  if (!/^[0-9a-fA-F]*$/.test(value)) throw new Error(`${label} contains non-hex characters`);

  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function assertByteLength(value: Uint8Array, expected: number | undefined, label: string) {
  if (expected !== undefined && value.length !== expected) {
    throw new Error(`${label} must be ${expected} bytes, got ${value.length}`);
  }
}

function assertHexBytes(value: Hex, label: string, expectedBytes?: number): Hex {
  if (!/^0x[0-9a-fA-F]*$/.test(value)) throw new Error(`${label} must be 0x-prefixed hex`);
  const byteLength = (value.length - 2) / 2;
  if (!Number.isInteger(byteLength)) throw new Error(`${label} must have an even number of hex characters`);
  if (expectedBytes !== undefined && byteLength !== expectedBytes) {
    throw new Error(`${label} must be ${expectedBytes} bytes, got ${byteLength}`);
  }
  return value.toLowerCase() as Hex;
}

function asciiBytes(value: string): Uint8Array {
  const out = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code > 0x7f) throw new Error("ML-DSA context must be ASCII");
    out[i] = code;
  }
  return out;
}

function contextBytes(context: string | Uint8Array = MINERVA_PQ_TX_CONTEXT): Uint8Array {
  return typeof context === "string" ? asciiBytes(context) : context;
}

function messageBytes(message: Hex | Uint8Array): Uint8Array {
  return typeof message === "string" ? hexToBytes(message, "message") : message;
}

export function generateMLDSA65KeyPair(seed?: Uint8Array | Hex): MLDSA65KeyPair {
  const seedBytes = typeof seed === "string" ? hexToBytes(seed, "seed") : seed;
  if (seedBytes) assertByteLength(seedBytes, ml_dsa65.lengths.seed, "seed");

  const keypair = ml_dsa65.keygen(seedBytes);
  return {
    publicKey: bytesToHex(keypair.publicKey),
    privateKey: bytesToHex(keypair.secretKey),
  };
}

export function signMLDSA65(
  message: Hex | Uint8Array,
  privateKey: Hex | Uint8Array,
  options: MLDSA65SignOptions = {},
): Hex {
  const secretKey = typeof privateKey === "string" ? hexToBytes(privateKey, "privateKey") : privateKey;
  assertByteLength(secretKey, ML_DSA_65_SECRET_KEY_BYTES, "privateKey");

  const signature = ml_dsa65.sign(messageBytes(message), secretKey, {
    context: contextBytes(options.context),
    extraEntropy: options.deterministic === true ? false : undefined,
  });
  return bytesToHex(signature);
}

/** Verifies an ML-DSA-65 signature over `message` (default context MINERVA_PQ_TX_CONTEXT). */
export function verifyMLDSA65(
  signature: Hex | Uint8Array,
  message: Hex | Uint8Array,
  publicKey: Hex | Uint8Array,
  options: Pick<MLDSA65SignOptions, "context"> = {},
): boolean {
  const sig = typeof signature === "string" ? hexToBytes(signature, "signature") : signature;
  const pk = typeof publicKey === "string" ? hexToBytes(publicKey, "publicKey") : publicKey;
  if (sig.length !== ML_DSA_65_SIGNATURE_BYTES || pk.length !== ML_DSA_65_PUBLIC_KEY_BYTES) return false;
  try {
    return ml_dsa65.verify(sig, messageBytes(message), pk, { context: contextBytes(options.context) });
  } catch {
    return false;
  }
}

function quantityToBigInt(value: MinervaPQNumberish | undefined, label: string): bigint {
  if (value === undefined) return 0n;
  if (typeof value === "bigint") {
    if (value < 0n) throw new Error(`${label} must be non-negative`);
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} must be a non-negative safe integer`);
    return BigInt(value);
  }
  const trimmed = value.trim();
  if (/^0x[0-9a-fA-F]+$/.test(trimmed)) {
    const parsed = BigInt(trimmed);
    if (parsed < 0n) throw new Error(`${label} must be non-negative`);
    return parsed;
  }
  if (/^[0-9]+$/.test(trimmed)) return BigInt(trimmed);
  throw new Error(`${label} must be a bigint, safe integer, decimal string, or hex quantity`);
}

function assertUint64(value: bigint, label: string) {
  if (value > 0xffffffffffffffffn) throw new Error(`${label} must fit in uint64`);
}

function quantityToRlpHex(value: bigint): Hex {
  return value === 0n ? "0x" : numberToHex(value);
}

function normalizePQAlgorithm(value: number | undefined): number {
  const algorithm = value ?? MINERVA_PQ_ALGORITHM_MLDSA65;
  if (algorithm !== MINERVA_PQ_ALGORITHM_MLDSA65 && algorithm !== MINERVA_PQ_ALGORITHM_HASH_LADDER_1) {
    throw new Error(`unsupported pqAlgorithm ${algorithm}; MinervaPQTxV1 accepts 1 (ML-DSA-65) and 2 (MHL-1, from the minervaHashLadder fork)`);
  }
  return algorithm;
}

function normalizePolicyVersion(value: number | undefined): number {
  const version = value ?? 0;
  if (!Number.isSafeInteger(version) || version < 0 || version > 0xffffffff) {
    throw new Error("policyVersion must be a uint32");
  }
  return version;
}

function normalizeMinervaPQAccessList(
  accessList: readonly MinervaPQAccessListEntry[] = [],
): readonly MinervaPQAccessListEntry[] {
  return accessList.map((entry, index) => ({
    address: getAddress(entry.address) as Hex,
    storageKeys: entry.storageKeys.map((storageKey, storageKeyIndex) =>
      assertHexBytes(storageKey, `accessList[${index}].storageKeys[${storageKeyIndex}]`, 32),
    ),
  }));
}

function serializeMinervaPQAccessList(accessList: readonly MinervaPQAccessListEntry[]): readonly RlpHex[] {
  return accessList.map((entry) => [entry.address, entry.storageKeys] as const);
}

function normalizeMinervaPQTxV1(tx: MinervaPQTxV1Signed): NormalizedMinervaPQTxV1 & { pqSignature: Hex };
function normalizeMinervaPQTxV1(tx: MinervaPQTxV1Unsigned): NormalizedMinervaPQTxV1;
function normalizeMinervaPQTxV1(tx: MinervaPQTxV1Unsigned | MinervaPQTxV1Signed): NormalizedMinervaPQTxV1 {
  const chainId = quantityToBigInt(tx.chainId, "chainId");
  const nonce = quantityToBigInt(tx.nonce, "nonce");
  const gas = quantityToBigInt(tx.gas, "gas");
  assertUint64(nonce, "nonce");
  assertUint64(gas, "gas");

  const factorySalt = assertHexBytes(tx.factorySalt ?? MINERVA_ZERO_HASH, "factorySalt", 32);
  const pqAlgorithm = normalizePQAlgorithm(tx.pqAlgorithm);
  const hashLadder = pqAlgorithm === MINERVA_PQ_ALGORITHM_HASH_LADDER_1;
  const pqPublicKey = assertHexBytes(
    tx.pqPublicKey,
    "pqPublicKey",
    hashLadder ? MHL1_ACCOUNT_KEY_BYTES : ML_DSA_65_PUBLIC_KEY_BYTES,
  );
  const policyVersion = normalizePolicyVersion(tx.policyVersion);
  // Policy version 0: the initial key still controls the account, so the address
  // is CREATE2(publicKey, salt) from the algorithm's factory. After a rotation the
  // key no longer derives the address and the caller must name the account
  // explicitly; the node checks the AccountControlRegistry record.
  const derived = hashLadder
    ? deriveMinervaHashLadderAccountAddress(pqPublicKey, factorySalt)
    : deriveMinervaPQAccountAddress(pqPublicKey, factorySalt);
  let account: Hex;
  if (policyVersion === 0) {
    if (tx.account && getAddress(tx.account) !== derived) {
      throw new Error("account must match the MinervaPQTxV1 publicKey/factorySalt binding at policy version 0");
    }
    account = derived;
  } else {
    if (!tx.account) throw new Error("account is required when policyVersion > 0 (rotated account)");
    account = getAddress(tx.account) as Hex;
  }

  const normalized: NormalizedMinervaPQTxV1 = {
    chainId,
    nonce,
    gasTipCap: quantityToBigInt(tx.gasTipCap, "gasTipCap"),
    gasFeeCap: quantityToBigInt(tx.gasFeeCap, "gasFeeCap"),
    gas,
    account,
    factorySalt,
    to: tx.to ? (getAddress(tx.to) as Hex) : "0x",
    value: quantityToBigInt(tx.value, "value"),
    data: assertHexBytes(tx.data ?? "0x", "data"),
    accessList: normalizeMinervaPQAccessList(tx.accessList),
    pqPublicKey,
    pqAlgorithm: normalizePQAlgorithm(tx.pqAlgorithm),
    policyVersion,
  };

  if ("pqSignature" in tx && tx.pqSignature !== undefined) {
    normalized.pqSignature = assertHexBytes(tx.pqSignature, "pqSignature", hashLadder ? MHL1_SIGNATURE_BYTES : ML_DSA_65_SIGNATURE_BYTES);
  }

  return normalized;
}

function minervaPQContextHex(context: string): Hex {
  return stringToHex(context) as Hex;
}

/** The account control commitment the node compares against: keccak256(publicKey). */
export function controlCommitment(publicKey: Hex): Hex {
  return keccak256(assertHexBytes(publicKey, "pqPublicKey", ML_DSA_65_PUBLIC_KEY_BYTES));
}

/** Size of an algorithm-2 account key: the 64-byte MHL-1 public key and its startNonce (uint64 BE). */
export const MHL1_ACCOUNT_KEY_BYTES = MHL1_PUBLIC_KEY_BYTES + 8;

/**
 * The algorithm-2 account key for an MHL-1 seed. startNonce is 0 for a new account's
 * initial key, and the rotation transaction's nonce plus one for a key installed by
 * rotateNative. The node requires leaf = nonce - startNonce, so a startNonce above the
 * account's next nonce makes the key unusable.
 */
export function mhl1AccountKey(seed: Hex | Uint8Array, startNonce: MinervaPQNumberish = 0): Hex {
  const start = quantityToBigInt(startNonce, "startNonce");
  assertUint64(start, "startNonce");
  const { publicKey } = generateMHL1KeyPair(seed);
  return concatHex([publicKey, numberToHex(start, { size: 8 })]);
}

/** startNonce of an algorithm-2 account key. */
export function mhl1KeyStartNonce(accountKey: Hex): bigint {
  const key = assertHexBytes(accountKey, "pqPublicKey", MHL1_ACCOUNT_KEY_BYTES);
  return BigInt(`0x${key.slice(2 + MHL1_PUBLIC_KEY_BYTES * 2)}`);
}

/** Counterfactual address of a hash-ladder account (factory 0x…0206). */
export function deriveMinervaHashLadderAccountAddress(accountKey: Hex, factorySalt: Hex = MINERVA_ZERO_HASH): Hex {
  const key = assertHexBytes(accountKey, "pqPublicKey", MHL1_ACCOUNT_KEY_BYTES);
  const salt = assertHexBytes(factorySalt, "factorySalt", 32);
  const constructorArgs = encodeAbiParameters(
    [{ type: "bytes" }, { type: "address" }, { type: "address" }],
    [key, MINERVA_SECURITY_MODE_REGISTRY, MINERVA_ACCOUNT_READINESS_REGISTRY],
  );
  const initCodeHash = keccak256(concatHex([MINERVA_HASH_LADDER_ACCOUNT_CREATION_CODE, constructorArgs]));
  const digest = keccak256(
    concatHex([`0xff${MINERVA_HASH_LADDER_ACCOUNT_FACTORY.slice(2)}${salt.slice(2)}${initCodeHash.slice(2)}`]),
  );
  return getAddress(`0x${digest.slice(-40)}`) as Hex;
}

export function deriveMinervaPQAccountAddress(publicKey: Hex, factorySalt: Hex = MINERVA_ZERO_HASH): Hex {
  const normalizedPublicKey = assertHexBytes(publicKey, "pqPublicKey", ML_DSA_65_PUBLIC_KEY_BYTES);
  const normalizedSalt = assertHexBytes(factorySalt, "factorySalt", 32);
  const constructorArgs = encodeAbiParameters(
    [{ type: "bytes" }, { type: "address" }, { type: "address" }],
    [normalizedPublicKey, MINERVA_SECURITY_MODE_REGISTRY, MINERVA_ACCOUNT_READINESS_REGISTRY],
  );
  const initCodeHash = keccak256(concatHex([MINERVA_ACCOUNT_CREATION_CODE, constructorArgs]));
  const digest = keccak256(
    concatHex([`0xff${MINERVA_ACCOUNT_FACTORY.slice(2)}${normalizedSalt.slice(2)}${initCodeHash.slice(2)}`]),
  );
  return getAddress(`0x${digest.slice(-40)}`) as Hex;
}

function minervaPQTxV1SigningFields(tx: NormalizedMinervaPQTxV1): readonly RlpHex[] {
  return [
    minervaPQContextHex(MINERVA_PQ_TX_CONTEXT),
    quantityToRlpHex(tx.chainId),
    quantityToRlpHex(tx.nonce),
    quantityToRlpHex(tx.gasTipCap),
    quantityToRlpHex(tx.gasFeeCap),
    quantityToRlpHex(tx.gas),
    tx.account,
    tx.factorySalt,
    tx.to,
    quantityToRlpHex(tx.value),
    tx.data,
    serializeMinervaPQAccessList(tx.accessList),
    quantityToRlpHex(BigInt(tx.pqAlgorithm)),
    tx.pqPublicKey,
    quantityToRlpHex(BigInt(tx.policyVersion)),
  ];
}

function minervaPQTxV1EnvelopeFields(tx: NormalizedMinervaPQTxV1 & { pqSignature: Hex }): readonly RlpHex[] {
  return [
    quantityToRlpHex(tx.chainId),
    quantityToRlpHex(tx.nonce),
    quantityToRlpHex(tx.gasTipCap),
    quantityToRlpHex(tx.gasFeeCap),
    quantityToRlpHex(tx.gas),
    tx.account,
    tx.factorySalt,
    tx.to,
    quantityToRlpHex(tx.value),
    tx.data,
    serializeMinervaPQAccessList(tx.accessList),
    quantityToRlpHex(BigInt(tx.pqAlgorithm)),
    tx.pqPublicKey,
    quantityToRlpHex(BigInt(tx.policyVersion)),
    tx.pqSignature,
  ];
}

function hashNormalizedMinervaPQTxV1(tx: NormalizedMinervaPQTxV1): Hex {
  return keccak256(concatHex([MINERVA_PQ_TX_TYPE_HEX, toRlp(minervaPQTxV1SigningFields(tx))]));
}

export function hashMinervaPQTxV1(tx: MinervaPQTxV1Unsigned): Hex {
  return hashNormalizedMinervaPQTxV1(normalizeMinervaPQTxV1(tx));
}

export function serializeMinervaPQTxV1(tx: MinervaPQTxV1Signed): Hex {
  const normalized = normalizeMinervaPQTxV1(tx);
  return concatHex([MINERVA_PQ_TX_TYPE_HEX, toRlp(minervaPQTxV1EnvelopeFields(normalized))]);
}

export function signMinervaPQTxV1(tx: MinervaPQTxV1SignRequest): MinervaPQTxV1SignResult {
  const normalized = normalizeMinervaPQTxV1(tx);
  const signingHash = hashNormalizedMinervaPQTxV1(normalized);
  let signature: Hex;
  if (normalized.pqAlgorithm === MINERVA_PQ_ALGORITHM_HASH_LADDER_1) {
    if (!tx.mhl1Seed) throw new Error("mhl1Seed is required for pqAlgorithm 2");
    const start = mhl1KeyStartNonce(normalized.pqPublicKey);
    if (normalized.nonce < start) throw new Error(`nonce ${normalized.nonce} is below the key's startNonce ${start}`);
    const leaf = normalized.nonce - start;
    if (leaf >= BigInt(MHL1_CAPACITY)) throw new Error(`key exhausted: leaf ${leaf} exceeds ${MHL1_CAPACITY - 1}; rotate to a new key`);
    if (generateMHL1KeyPair(tx.mhl1Seed).publicKey.toLowerCase() !== normalized.pqPublicKey.slice(0, 2 + MHL1_PUBLIC_KEY_BYTES * 2).toLowerCase()) {
      throw new Error("mhl1Seed does not match pqPublicKey");
    }
    signature = signMHL1(signingHash, tx.mhl1Seed, Number(leaf), { context: MINERVA_PQ_TX_CONTEXT });
  } else {
    if (!tx.pqPrivateKey) throw new Error("pqPrivateKey is required for pqAlgorithm 1");
    signature = signMLDSA65(signingHash, tx.pqPrivateKey, { context: MINERVA_PQ_TX_CONTEXT });
  }
  const { pqPrivateKey: _pqPrivateKey, mhl1Seed: _mhl1Seed, ...unsignedTx } = tx;
  const transaction: MinervaPQTxV1Signed = {
    ...unsignedTx,
    account: normalized.account,
    factorySalt: normalized.factorySalt,
    to: tx.to ? (getAddress(tx.to) as Hex) : undefined,
    value: normalized.value.toString(),
    data: normalized.data,
    accessList: normalized.accessList,
    pqAlgorithm: normalized.pqAlgorithm,
    policyVersion: normalized.policyVersion,
    pqSignature: signature,
  };

  return {
    signingHash,
    signature,
    rawTransaction: serializeMinervaPQTxV1(transaction),
    transaction,
  };
}

export async function jsonRpc<T>(rpcUrl: string, method: string, params: unknown[] = []): Promise<T> {
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const payload = (await response.json()) as { result?: T; error?: { message?: string } };
  if (payload.error) throw new Error(payload.error.message ?? `${method} failed`);
  return payload.result as T;
}

export async function sendRawMinervaPQTxV1(
  rawTransaction: Hex,
  config: { rpcUrl: string },
  method = "minerva_sendRawPQTransaction",
): Promise<Hex> {
  return jsonRpc<Hex>(config.rpcUrl, method, [assertHexBytes(rawTransaction, "rawTransaction")]);
}

export function createViemTransport(rpcUrl: string) {
  return http(rpcUrl);
}
