export type EvidenceStatus =
  | "PLANNED"
  | "IMPLEMENTED"
  | "LOCALLY TESTED"
  | "MULTI-NODE VERIFIED"
  | "INDEPENDENTLY REVIEWED";

export const STATUS_ORDER: EvidenceStatus[] = [
  "PLANNED",
  "IMPLEMENTED",
  "LOCALLY TESTED",
  "MULTI-NODE VERIFIED",
  "INDEPENDENTLY REVIEWED",
];

export const STATUS_MEANING: Record<EvidenceStatus, string> = {
  PLANNED: "Specified, not built.",
  IMPLEMENTED: "In the node, contracts or wallet, with the rule documented; test evidence incomplete.",
  "LOCALLY TESTED": "Unit tests and live devnet smokes pass on a single operator machine.",
  "MULTI-NODE VERIFIED": "Behaviour reproduced across independently run nodes, including restart and resync.",
  "INDEPENDENTLY REVIEWED": "Examined by a party outside the project with a published report.",
};

export interface EvidenceArea {
  id: string;
  area: string;
  requirement: string;
  status: EvidenceStatus;
  scope: string;
  evidence: string[];
  reproduce: string[];
  limitations: string[];
}

/**
 * Minerva Core v1: what has been demonstrated, from the test suites and smokes in the
 * repository. Statuses are deliberately conservative: nothing here is independently reviewed.
 */
export const CORE_V1: EvidenceArea[] = [
  {
    id: "authorization",
    area: "Authorization coverage",
    requirement:
      "Every native transaction is authorized by an ML-DSA-65 signature bound to the account's current control policy. No ECDSA path exists.",
    status: "LOCALLY TESTED",
    scope: "Devnet unit tests and live smokes; public testnet by wallet acceptance from one operator machine.",
    evidence: [
      "TestMinervaPQTxRejectsInvalidAuthorization, TestMinervaPQTxCannotUseECDSASigner, TestMinervaPQTxSenderAndCoding (core/types)",
      "TestMinervaNativeOnlyRuleRejects…, TestMinervaEOATxsDisabledRejects… (core/txpool): legacy transaction types refused at admission",
      "pnpm pq-native:acceptance; pnpm devnet:pq-native-raw-smoke; wallet acceptance flows against devnet and testnet",
    ],
    reproduce: ["pnpm coregeth:test", "pnpm pq-native:acceptance", "pnpm devnet:start && pnpm devnet:pq-native-raw-smoke"],
    limitations: [
      "Execution paths mapped: native transfers, self-calls, executeNative and executePQ. Sponsored or relayed account operations are outside this milestone.",
    ],
  },
  {
    id: "block-validation",
    area: "Block validation",
    requirement:
      "A block that contains a transaction of another type, or a native transaction that fails the account-control check, is invalid on import, not only refused by the transaction pool.",
    status: "IMPLEMENTED",
    scope: "The rule lives in the state processor and block validator; its precheck is unit-tested; block-import tests are pending.",
    evidence: [
      "minervaNativeOnly fork: enforced in core/minerva.go, the block validator and the state processor; chain-config fork, no node setting",
      "The same account-control precheck runs at txpool admission, in the state transition and during block processing (TestMinervaRotatedOutKeyIsRejectedOnNativePath exercises the precheck)",
      "Live devnet and testnet nodes refuse eth_sendRawTransaction for non-native types",
    ],
    reproduce: ["pnpm coregeth:test", "pnpm node:doctor (checks the fork activations against the genesis file)"],
    limitations: [
      "No dedicated test imports a block carrying an invalid-authorization transaction through InsertChain yet. Until it exists this area stays at IMPLEMENTED.",
    ],
  },
  {
    id: "rotation",
    area: "Control Key rotation",
    requirement:
      "After a rotation takes effect, the previous Control Key is rejected on the native path at every policy version, and the new key controls the same address.",
    status: "LOCALLY TESTED",
    scope: "Devnet unit tests and a live rotation smoke; wallet rotation acceptance on devnet.",
    evidence: [
      "TestMinervaRotatedOutKeyIsRejectedOnNativePath: key A refused at policy version 0 and 1 after rotation; key B accepted at version 1; wrong versions refused",
      "TestMinervaPQTxSkipsCreate2BindingAfterRotation: the address stays bound to the initial key derivation while control moves to the new key",
      "pnpm devnet:pq-rotation-smoke: live run, key A refused after rotation, key B controls the same address",
    ],
    reproduce: ["pnpm coregeth:test", "pnpm devnet:start && pnpm devnet:pq-rotation-smoke"],
    limitations: ["Verified on single-node devnets and the single-operator testnet; not yet across independently run nodes."],
  },
  {
    id: "recovery",
    area: "Recovery and permissions",
    requirement:
      "Alternate authorization modules (device keys, recovery) preserve the account policy: a device key cannot rotate or spend outside its scope; recovery ends in a registry write like any rotation.",
    status: "LOCALLY TESTED",
    scope: "Device keys: unit, Foundry and live smoke. Recovery: encrypted Recovery Kit tested; policy-based recovery not built.",
    evidence: [
      "TestMinervaDeviceKeyNativePath: device keys admitted only for zero-value self-calls; revoked keys rejected at consensus",
      "MinervaAccount Foundry scope tests: allowed targets, value window, expiry, protected targets",
      "pnpm devnet:pq-device-key-smoke; wallet device-key acceptance; pnpm devnet:wallet-pq-backup-smoke (Recovery Kit restores and signs)",
    ],
    reproduce: ["pnpm contracts:test", "pnpm devnet:start && pnpm devnet:pq-device-key-smoke"],
    limitations: [
      "Guardian or social recovery policies are PLANNED; today recovery means restoring the encrypted ML-DSA key from the Recovery Kit and rotating.",
    ],
  },
  {
    id: "replay",
    area: "Replay protection",
    requirement:
      "A signature is valid for one account, one network, one operation and one nonce, and under one policy version.",
    status: "LOCALLY TESTED",
    scope: "Unit tests in Go and TypeScript; devnet smokes cover the nonce path.",
    evidence: [
      "TestMinervaPQTxRejectsWrongChain: the chain id is part of the signing hash",
      "TestMinervaPQTxRejectsMismatchedAccountBinding: the account address is bound into the signature",
      "pq-native-tx tests: policyVersion is part of the signing domain; the EVM account nonce is the only nonce",
    ],
    reproduce: ["pnpm coregeth:test", "pnpm --filter @minervaquantum/pq-native-tx test"],
    limitations: [],
  },
  {
    id: "mldsa",
    area: "ML-DSA integration",
    requirement:
      "The verifier rejects invalid and malformed inputs without reverting, activates by fork block, and agrees with an independent implementation on the same vectors.",
    status: "LOCALLY TESTED",
    scope: "Precompile unit tests; cross-implementation agreement in every smoke (wallet signs with @noble/post-quantum, the node verifies with Cloudflare CIRCL).",
    evidence: [
      "TestMinervaMLDSA65PrecompileValidAndInvalid, TestMinervaMLDSA65PrecompileMalformedInputReturnsFalse, TestMinervaPrecompileActivatesByForkBlock (core/vm)",
      "TestMinervaPQTxMatchesWalletEncoderFixture: one golden vector shared by the Go node and the TypeScript encoder",
      "TestMinervaTxContextPrecompile: MINERVA_TX_CONTEXT returns the executing transaction's authorization",
    ],
    reproduce: ["pnpm coregeth:test", "pnpm --filter @minervaquantum/pq-native-tx test"],
    limitations: [
      "Verification gas is a flat 250,000 placeholder; the per-byte model is open.",
      "FIPS 204 known-answer vectors are not yet wired into the node suite.",
    ],
  },
  {
    id: "compatibility",
    area: "Compatibility",
    requirement:
      "Transaction type, precompile addresses, system-contract addresses and EVM rules are fixed, documented and checked by the node's doctor.",
    status: "IMPLEMENTED",
    scope: "Documented in the protocol docs and the chain configuration; checked by minerva doctor.",
    evidence: [
      "Type 0x4D envelope; ML-DSA-65 verify at 0x…4D00, MINERVA_TX_CONTEXT at 0x…4D01; system contracts 0x…0201 to 0x…0205",
      "Shanghai-level EVM at genesis; blob transactions and EIP-7702 never; every other transaction type invalid",
      "TestTxTypeSetRepresentsMinervaType…; minerva doctor checks forks, genesis hash and system contracts",
    ],
    reproduce: ["pnpm node:doctor", "minerva-geth genesis-hash <genesis.json>"],
    limitations: ["Compatibility notes for contract tooling (signers, permits, 1271) are documented but not covered by an automated scanner."],
  },
  {
    id: "multi-node",
    area: "Multi-node behaviour",
    requirement:
      "Independently run nodes agree on validity, survive restart and resync, and handle reorganisations without divergent account state.",
    status: "LOCALLY TESTED",
    scope: "Two-node devnet smoke (peering and block sync) only; the public testnet runs one operator node plus its bootnode identity.",
    evidence: ["scripts/devnet/multinode-smoke.sh: a second node peers with the miner and follows its blocks"],
    reproduce: ["bash scripts/devnet/multinode-smoke.sh"],
    limitations: [
      "No restart, resync or reorg suite yet; no second operator on the public testnet. MULTI-NODE VERIFIED is not claimed for any area.",
    ],
  },
  {
    id: "release",
    area: "Release integrity",
    requirement: "Node builds are reproducible and releases carry a classical and a post-quantum signature over the same checksums.",
    status: "LOCALLY TESTED",
    scope: "Two builds of one commit compared byte for byte; signatures verified by the release tooling.",
    evidence: [
      "scripts/release/check-reproducible.sh: identical SHA-256 for two builds (commit 73a7404, 2026-10-20, linux/amd64, go1.22.12)",
      "SSH-signed SHA256SUMS plus an ML-DSA-65 signature (context MINERVA_RELEASE_V1); wallet 0.2.1 through 0.4.0 published with the same scheme",
    ],
    reproduce: ["bash scripts/release/check-reproducible.sh", "pnpm --filter @minervaquantum/pq-native-tx release:pq verify <pub> SHA256SUMS SHA256SUMS.mldsa65.json"],
    limitations: ["Reproducibility is shown for linux/amd64 only."],
  },
];

export const NOT_CLAIMED = [
  "No area is independently reviewed.",
  "No area is multi-node verified; the public testnet has one operator node.",
  "The bridge is a separate security gate with classical guardian keys; Core v1 says nothing about bridged funds.",
  "Using a FIPS 204 algorithm is not, by itself, evidence that the transaction, recovery and block-validation integration is correct. The tests above are that evidence, within their stated scope.",
];
