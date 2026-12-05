# Hash-ladder accounts: MHL-1 signatures and the `minervaHashLadder` fork

Status: specification, 2026-12-06. Implemented in the node, the contracts and the SDK, and accepted end to end on a live devnet (`pnpm --filter @minervaquantum/pq-native-tx devnet:hash-ladder-smoke` against a devnet whose genesis sets `minervaHashLadderFBlock`); not yet scheduled on any public network. Decided: hash-based keys become a second everyday account key type (option A), selectable at wallet creation like a seed phrase versus a private key on EVM wallets. This needs a named fork. Implementation order is at the end.

## 1. The signature scheme: MHL-1

MHL-1 is XMSS^MT (RFC 8391 structure) with keccak256 and the "simple" tweakable-hash instantiation of SPHINCS+, so that the EVM, the node and the wallet all use one hash. The 2015 Casper hash ladder is the ancestor; the Merkle tree, the checksum chains and the one-time keys are the same idea, with the standard address scheme added.

Parameters (fixed, part of the algorithm id):

| Name | Value |
|---|---|
| n | 32 bytes |
| hash | keccak256 |
| w | 16 (4 bits per chain) |
| len1, len2, len | 64, 3, 67 |
| d (layers) | 2 |
| h (total height) | 16, so h' = 8 per layer |
| capacity | 65,536 signatures per key |

### Address (ADRS), 32 bytes, big-endian fields

`layer (4) ‖ tree (12) ‖ type (4) ‖ keypair (4) ‖ chain or treeHeight (4) ‖ hash or treeIndex (4)`

Types: `0` WOTS_HASH (chain steps), `1` WOTS_PK (public-key compression), `2` TREE (tree nodes), `5` WOTS_PRF (secret chain starts). Unused fields are zero.

### Hash functions

- `F(PKseed, ADRS, M) = keccak256(PKseed ‖ ADRS ‖ M)`, M 32 bytes
- `H(PKseed, ADRS, L ‖ R) = keccak256(PKseed ‖ ADRS ‖ L ‖ R)`
- `T(PKseed, ADRS, M) = keccak256(PKseed ‖ ADRS ‖ M)`, M = 67 × 32 bytes
- `PRF(SKseed, ADRS) = keccak256(SKseed ‖ ADRS)`
- `Hmsg(ctx, PKseed, root, M) = keccak256(byte(len(ctx)) ‖ ctx ‖ PKseed ‖ root ‖ M)`

### Keys

- Master seed `S` (32 bytes) from the wallet. `SKseed = keccak256("MHL1-SK" ‖ S)`, `PKseed = keccak256("MHL1-PK" ‖ S)`.
- WOTS secret chain `i` of keypair `k` in tree `t` at layer `l`: `sk_i = PRF(SKseed, ADRS{layer=l, tree=t, type=WOTS_PRF, keypair=k, chain=i, hash=0})`.
- Chain: `chain(X, start, steps, ADRS)`: for `j` in `start .. start+steps-1`: `ADRS.hash = j; X = F(PKseed, ADRS, X)` with `ADRS.type = WOTS_HASH`.
- WOTS public key: `pk_i = chain(sk_i, 0, 15)`; compressed leaf `= T(PKseed, ADRS{type=WOTS_PK, keypair=k}, pk_0 ‖ … ‖ pk_66)`.
- Tree node at height `z`, index `x`: `H(PKseed, ADRS{type=TREE, treeHeight=z, treeIndex=x}, left ‖ right)`; leaves are compressed WOTS keys at height 0.
- Public key `PK = PKseed ‖ root` (64 bytes), where `root` is the root of the single layer-1 tree. Commitment `= keccak256(PK)`.
- Keygen computes 256 layer-1 WOTS public keys and one tree: about 260,000 keccak calls, well under a second in JavaScript.

### Message digits

`digits = base_w(Hmsg(...), 16)` gives 64 digits. `csum = Σ (15 − digit_i)` (max 960, fits 10 bits); `csum <<= 4` (so it fills 12 bits in 2 bytes), then `base_w` of those 2 bytes gives 3 digits appended, exactly as RFC 8391 section 3.1.5.

### Signing leaf `idx` (0 ≤ idx < 65,536) over message `M` with context `ctx`

1. `layer-0 tree t0 = idx >> 8`, `leaf k0 = idx & 0xff`. Digest `D0 = Hmsg(ctx, PKseed, root, M)`.
2. WOTS sign `D0` with keypair `k0` of tree `t0` at layer 0: `sig_i = chain(sk_i, 0, digit_i)`.
3. Auth path of `k0` in tree `t0` (8 nodes, bottom up). Root `r0`.
4. Layer 1: tree 0, keypair `k1 = idx >> 8`. WOTS sign `r0` directly (no Hmsg; `r0` is already 32 bytes). Auth path of `k1` (8 nodes).
5. Signature `= idx (4 bytes BE) ‖ wots0 (67×32) ‖ auth0 (8×32) ‖ wots1 (67×32) ‖ auth1 (8×32)` = 4,804 bytes.

### Design note: the message hash is not randomized

XMSS (RFC 8391) hashes the message as `H_msg(r ‖ root ‖ idx ‖ M)`, where `r` is a fresh per-signature value derived from a secret PRF key. MHL-1 uses `Hmsg(ctx, PKseed, root, M)`: no randomizer and no leaf index.

Consequence: the security of the digest rests on the collision resistance of keccak256 (about 2^128 classically) instead of the weaker requirement that randomized hashing gives (target collision resistance). To exploit it, an attacker needs two messages with the same `Hmsg` digest under the victim's key and must get the victim to sign one of them, which means finding a keccak256 collision in the 32-byte transaction signing hash first. That is the same assumption Ethereum makes for transaction hashes, and MHL-1 already depends on keccak256 for every other hash it computes.

Why it is acceptable here: every MHL-1 message is a transaction signing hash built by the signer's own wallet, the leaf is fixed by the nonce rule rather than chosen per message, and `PKseed`, `root` and the context separate one key's digests from every other key's. Leaving the index out is safe for the same reason: a signature on leaf `i` only verifies against the WOTS key at leaf `i`, and consensus fixes `i` from the nonce.

A future revision (MHL-2) could add `r` and `idx` to the digest, at the cost of 32 more signature bytes and a new algorithm id. MHL-1 keeps the simpler digest; its parameters and code are recorded above and cross-checked between the Go and TypeScript implementations.

### Verifying

1. Parse; reject wrong length or `idx ≥ 65,536`.
2. `D0 = Hmsg(ctx, PKseed, root, M)`; recover WOTS pk from `wots0` by chaining each `sig_i` for `15 − digit_i` steps starting at `digit_i`; compress to leaf; climb `auth0` with leaf index `k0` to `r0` (layer 0, tree `t0`).
3. Recover layer-1 pk from `wots1` with message `r0`; compress; climb `auth1` with leaf index `k1` (layer 1, tree 0) to `r1`.
4. Valid iff `r1 == root`. About 2,050 keccak calls.

Deterministic throughout: same seed, index and message give the same signature.

## 2. Protocol changes, activated by `minervaHashLadderFBlock`

### Algorithm id

`MinervaPQAlgorithmHashLadder1 = 2`. In a type `0x4D` transaction: `PQPublicKey` is 72 bytes (see below), `PQSignature` 4,804 bytes, `pqContext` stays `MINERVA_PQ_TX_V1`, the message is the existing `signingHash`. Before the fork block, algorithm 2 is rejected everywhere (txpool and block validation).

### One-time key safety is a consensus rule

The account key for algorithm 2 is 72 bytes: the 64-byte MHL-1 public key followed by `startNonce` (8 bytes, big-endian). The control commitment is `keccak256` of all 72 bytes, and the transaction's `signingHash` covers them, so `startNonce` is fixed for the life of the key. The node verifies the MHL-1 signature against the first 64 bytes and requires:

`tx.Nonce ≥ startNonce` and `idx == tx.Nonce − startNonce` and `idx < 65,536`.

For a given key `startNonce` never changes and an account nonce never decreases, so the leaf index strictly increases and a leaf can never be used twice, even by a wallet restored from the seed alone. No extra registry and no extra precompile are needed. Re-installing an earlier key later keeps its `startNonce`, so it continues at a higher leaf.

Choosing `startNonce`: `0` for the initial key of a new account; `N + 1` for a key installed by a rotation transaction with nonce `N`. A value below that only skips leaves. A value above it makes the key unusable, so the SDK refuses to build such a key. A key signs at most 65,536 transactions; the wallet rotates before that, warning at 90 %.

Invariants this rule relies on, each covered by a test:

- An account nonce never decreases. Deployment by the hash-ladder factory keeps the nonce, exactly as the genesis factory does today (`vm.EVM.create`), so `0x…0206` joins that exception from the fork block.
- `MinervaHashLadderAccount` contains no `SELFDESTRUCT` and no `DELEGATECALL`, so it can never be destroyed and recreated with a reset nonce.

Off-chain message signing with the control key is not offered for hash-ladder accounts in v1, since it would consume leaves outside the nonce rule. Device keys (ML-DSA-65) cover dapp message signing.

### Accounts

New system factory `MinervaHashLadderAccountFactory` at `0x…0206` and account `MinervaHashLadderAccount`, installed by the node at the fork block as an irregular state change (code set at the factory address; no balances). Block 0 is never processed, so a new chain that activates the fork at genesis must put the factory runtime in its genesis allocation instead; live networks activate at a later block. Counterfactual address for algorithm 2: CREATE2 from `0x…0206` with the new creation code and constructor `(bytes publicKey, registries)`, generated into Go like today's `tx_minerva_system_contracts_gen.go`.

`MinervaHashLadderAccount` never verifies signatures itself. Every control operation is native-path only (consensus verified the signature; `msg.sender == address(this)` and `MINERVA_TX_CONTEXT.signer == controlCommitment`):

- `executeNative(target, value, data)`: as today, with `call`, never `delegatecall`.
- `rotateNative(bytes newPublicKey)`: requires a 72-byte key, sets it, `policyVersion += 1`, records control (algorithm 2) and readiness.
- `enrollDeviceKeyNative`, `revokeDeviceKeyNative`: device keys stay ML-DSA-65 and use the existing registry paths.
- `executePQ`, `rotatePQKey`, `isValidSignature`: revert `Unsupported()`.

### Precompile for contracts

`0x…4D02` MHL-1 verify: `(bytes publicKey, bytes message, bytes context, bytes signature) → (bool)`, fixed gas 60,000 initially. Not used by the account; provided so guardians and other contracts can accept MHL-1 later.

### Gas

No extra intrinsic gas. Native transactions pay nothing per byte of authorization material today, for either algorithm; an algorithm-2 authorization (72-byte key and 4,804-byte signature) is smaller than an ML-DSA-65 one (1,952 and 3,309 bytes). Verification takes about 0.3 ms in Go. Authorization gas for both algorithms is part of the planned gas model fork.

### Fork wiring (every touchpoint of `MinervaAccountControlFBlock` plus the state change)

`params/types/coregeth` (field, getter, setter), `ctypes` interface, `goethereum` adapters, `genesisT`, fork id list, `core/minerva.go` validation, `transaction_signing.go` sender, txpool validation, `core/vm` precompile `0x4D02`, the factory exception in `vm.EVM.create`, irregular state change at the fork block, chain config docs, testnet genesis first with a block number, mainnet announced with a signed release.

## 3. Rules every wallet must follow

Consensus makes a leaf unusable twice on chain. Two dangers remain before a transaction is mined, and only the wallet can prevent them.

1. **Never sign a second transaction at a pending nonce.** A fee bump, a cancel, or a second device signing the same nonce puts two signatures on one leaf in public. With two signatures on one WOTS key an attacker can grind a message whose digits are all covered and front-run with a higher fee. A hash-ladder wallet therefore sets one generous fee, keeps every signed raw transaction in a journal until its nonce is mined, and rebroadcasts those exact bytes instead of signing again. One device per hash-ladder key; other devices use ML-DSA-65 device keys.
2. **Pin a rotation to its nonce.** The new key's `startNonce` must be the rotation transaction's nonce plus one. If the nonce moves between building the key and signing (a pending transaction dropped from the mempool), a key with a higher `startNonce` would become the only control key and could never sign. The wallet signs the rotation only at the exact nonce it built the key for.

Both rules are implemented in `wallet/packages/evm/src/hashLadder.ts` and exercised on a live devnet by `wallet/packages/evm/scripts/hash-ladder-live.ts`.

## 4. SDK and wallet

- `@minervaquantum/pq-native-tx`: `generateMHL1KeyPair(seed)`, `signMHL1(message, seed, idx, {context})`, `verifyMHL1`, `MINERVA_PQ_ALGORITHM_HASH_LADDER_1 = 2`; `signMinervaPQTxV1` derives `idx = nonce − startNonce` from the 72-byte key for algorithm 2; `deriveMinervaPQAccountAddress` takes the algorithm.
- Wallet: creation screen offers "ML-DSA-65 account" and "Hash-based account (MHL-1)". For MHL-1 the Recovery Kit holds the 32-byte master seed; no other state. Security screen shows "signatures left on this key": 65,536 minus (nonce minus the key's startNonce). Rotation offered at 90 %.

## 5. Implementation order

1. Reference MHL-1 in TypeScript with test vectors, and MHL-1 in Go in `crypto/hashladder`, cross-checked byte for byte.
2. Node: algorithm 2, nonce binding, precompile, fork wiring, tests, devnet activation at block 0.
3. Contracts: factory at `0x…0206` and account, generated creation code, Foundry tests including the no-SELFDESTRUCT and no-DELEGATECALL bytecode check.
4. SDK, acceptance smoke on devnet (create, send, rotate, exhaust and reject reuse).
5. Wallet creation type and screens.
6. Testnet fork at a block number, docs, then mainnet announcement.
