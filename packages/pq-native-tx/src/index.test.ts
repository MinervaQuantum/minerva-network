import assert from "node:assert/strict";
import { keccak256 } from "viem";
import {
  MINERVA_PQ_TX_TYPE_HEX,
  MINERVA_DEVNET_PQ_SEED,
  MINERVA_ZERO_HASH,
  deriveMinervaPQAccountAddress,
  generateMLDSA65KeyPair,
  hashMinervaPQTxV1,
  serializeMinervaPQTxV1,
  signMLDSA65,
  signMinervaPQTxV1,
  verifyMLDSA65,
  type Hex,
} from "./index.js";

const keypair = generateMLDSA65KeyPair(MINERVA_DEVNET_PQ_SEED);
const account = deriveMinervaPQAccountAddress(keypair.publicKey, MINERVA_ZERO_HASH);
assert.equal(account, "0x1A5B7E5aD719877ff97764c38aFAc1121E9ee3d7");

// Golden vector shared with the node: TestMinervaPQTxMatchesWalletEncoderFixture
// in clients/minerva-node/coregeth/core/types/transaction_signing_test.go.
const target = "0x000000000000000000000000000000000000dEaD" as Hex;
const fixture = {
  chainId: 77137,
  nonce: 4,
  gasTipCap: 1,
  gasFeeCap: 10,
  gas: 50_000,
  factorySalt: "0x0000000000000000000000000000000000000000000000000000000000000042" as Hex,
  to: target,
  value: 123,
  data: "0x010203" as Hex,
  accessList: [
    {
      address: "0x0000000000000000000000000000000000000100" as Hex,
      storageKeys: ["0x0000000000000000000000000000000000000000000000000000000000000001" as Hex],
    },
  ],
  pqPublicKey: keypair.publicKey,
};

assert.equal(
  deriveMinervaPQAccountAddress(keypair.publicKey, fixture.factorySalt),
  "0xf87588020fA2cBf6895E1E52E190796b6ECC188D",
);
assert.equal(hashMinervaPQTxV1(fixture), "0x10b34874997b4d0669d38d20ecde26ef7063df790cb21afb1d223c7b3d2f54d5");

const signed = signMinervaPQTxV1({ ...fixture, pqPrivateKey: keypair.privateKey });
assert.equal(signed.signingHash, "0x10b34874997b4d0669d38d20ecde26ef7063df790cb21afb1d223c7b3d2f54d5");
assert.equal(signed.rawTransaction.startsWith(MINERVA_PQ_TX_TYPE_HEX), true);
assert.equal((signed.rawTransaction.length - 2) / 2, 5421);
// Signing is hedged (FIPS 204): the signature bytes differ on every call, so the raw
// transaction is checked structurally rather than by a fixed hash.
assert.equal(verifyMLDSA65(signed.signature, signed.signingHash, keypair.publicKey), true, "transaction signature verifies");
assert.equal(serializeMinervaPQTxV1(signed.transaction), signed.rawTransaction, "re-serialization is stable");
{
  const again = signMinervaPQTxV1({ ...fixture, pqPrivateKey: keypair.privateKey });
  assert.equal(again.signingHash, signed.signingHash);
  assert.notEqual(again.signature, signed.signature, "hedged signing: a second signature differs");
  assert.equal(verifyMLDSA65(again.signature, again.signingHash, keypair.publicKey), true);
  const msg = "0x1234" as Hex;
  const d1 = signMLDSA65(msg, keypair.privateKey, { deterministic: true });
  const d2 = signMLDSA65(msg, keypair.privateKey, { deterministic: true });
  assert.equal(d1, d2, "deterministic: true still reproduces, for test vectors");
  assert.notEqual(signMLDSA65(msg, keypair.privateKey), signMLDSA65(msg, keypair.privateKey), "default is hedged");
}
assert.equal((signed.signature.length - 2) / 2, 3309);
assert.equal(signed.transaction.pqAlgorithm, 1);
assert.equal(signed.transaction.policyVersion, 0);

// policyVersion is part of the signing domain.
assert.notEqual(
  hashMinervaPQTxV1({ ...fixture, policyVersion: 1, account: "0xf87588020fA2cBf6895E1E52E190796b6ECC188D" }),
  hashMinervaPQTxV1(fixture),
);

// Algorithm 2 is MHL-1 (minervaHashLadder fork); ids beyond it stay unsupported.
assert.throws(() => hashMinervaPQTxV1({ ...fixture, pqAlgorithm: 3 }), /unsupported pqAlgorithm/);
assert.throws(() => hashMinervaPQTxV1({ ...fixture, pqAlgorithm: 2 }), /pqPublicKey must be 72 bytes/);
// After a rotation the key no longer derives the address: the account must be explicit.
assert.throws(() => hashMinervaPQTxV1({ ...fixture, policyVersion: 1 }), /account is required/);
const rotated = signMinervaPQTxV1({ ...fixture, policyVersion: 1, account: target, pqPrivateKey: keypair.privateKey });
assert.equal(rotated.transaction.account, target);
assert.equal(rotated.transaction.policyVersion, 1);
assert.throws(() => hashMinervaPQTxV1({ ...fixture, policyVersion: -1 }), /policyVersion must be a uint32/);
assert.throws(
  () =>
    signMinervaPQTxV1({
      ...fixture,
      account: "0x0000000000000000000000000000000000000001",
      pqPrivateKey: keypair.privateKey,
    }),
  /account must match/,
);

console.log("@minervaquantum/pq-native-tx tests passed");

// verifyMLDSA65 round trip: a signature verifies under its key and context only.
{
  const key = generateMLDSA65KeyPair(("0x" + "7a".repeat(32)) as Hex);
  const other = generateMLDSA65KeyPair(("0x" + "7b".repeat(32)) as Hex);
  const message = new Uint8Array([1, 2, 3, 4, 5]);
  const signature = signMLDSA65(message, key.privateKey, { context: "MINERVA_RELEASE_V1" });
  assert.equal(verifyMLDSA65(signature, message, key.publicKey, { context: "MINERVA_RELEASE_V1" }), true, "verifyMLDSA65 round trip");
  assert.equal(verifyMLDSA65(signature, new Uint8Array([1, 2, 3, 4, 6]), key.publicKey, { context: "MINERVA_RELEASE_V1" }), false, "tampered message");
  assert.equal(verifyMLDSA65(signature, message, other.publicKey, { context: "MINERVA_RELEASE_V1" }), false, "wrong key");
  assert.equal(verifyMLDSA65(signature, message, key.publicKey, { context: "OTHER" }), false, "wrong context");
  assert.equal(verifyMLDSA65("0x00", message, key.publicKey, { context: "MINERVA_RELEASE_V1" }), false, "malformed signature");
}

