# Minerva indexer API

The indexer (`services/indexer`) follows a Minerva node over JSON-RPC, stores blocks, transactions,
logs, token movements, PQ accounts and verified contract sources in SQLite, and serves them as JSON.
It is the data source of the explorer (`apps/explorer`), the wallets' activity views and the proof
bundles. Public testnet instance: `https://testnet.minervachain.org/api/indexer/`.

All responses are JSON with `access-control-allow-origin: *`. Addresses and hashes are lower-case.
Amounts in wei are decimal strings. Timestamps are Unix seconds unless named `*At` (ISO 8601).

Paginated lists return `{ items, nextCursor, total? }`. Pass `nextCursor` back as `?cursor=` to get
the next (older) page; `limit` defaults to 25, max 100. Cursors are `"<block>:<index>"` for
block-ordered lists, a block number for address lists, and an offset for token lists.

## Status

| Route | Body |
| --- | --- |
| `GET /status` (also `/health`, `/indexer/status`) | `ok, network, chainId, lastIndexedBlock, lastIndexedHash, head, lag, syncing, indexedBlockCount, transactionCount, eventCount, addressCount, reorgs, blocksPerSecond, lastError, updatedAt, verificationEnabled` |
| `GET /stats` | `network {name, chainId, nativeCurrency}`, `head {number, hash, timestamp}`, `sync {lastIndexedBlock, chainHead, lag}`, `totals {blocks, transactions, pqTransactions, failedTransactions, addresses, contracts, pqAccounts, tokens, tokenTransfers, events, verifiedContracts, gasUsed, burnedWei, minerBaseFeeWei, baseFeeBurnBps}`, `recent {avgBlockTimeSeconds, avgDifficulty, hashrateEstimate, avgGasUsed, blocksLast24h, transactionsLast24h, gasUsedLast24h, burnedLast24hWei}` |
| `GET /stats/daily?days=30` | `days: [{day, firstBlock, lastBlock, blocks, transactions, pqTransactions, failedTransactions, gasUsed, burnedWei, avgDifficulty, avgBlockTimeSeconds, tokenTransfers, newAddresses}]` |
| `GET /search?q=` | `results: [{type: block\|transaction\|address\|contract\|token\|pq-account, id, label?, ...}]`. Accepts a block number, block or tx hash, address, PQ key commitment, or a token / label name fragment. |
| `GET /methods` | `selectors: {"0x…": "functionName"}` for every known ABI fragment |

## Blocks

| Route | Body |
| --- | --- |
| `GET /blocks?limit=&before=` | page of `Block` (also under the legacy key `blocks`) |
| `GET /block/:numberOrHash` | `block: Block & { transactions: Tx[], transactionHashes }` |

`Block`: `number, numberHex, hash, parentHash, timestamp, miner, minerLabel, difficulty, totalDifficulty, gasLimit, gasUsed, baseFeePerGas, size, nonce, extraData, transactionCount, burnedWei, minerFeeWei`.
`burnedWei` is 70 % of `baseFeePerGas * gasUsed` (`baseFeeBurnBps` in `/stats`); `minerFeeWei` is the other 30 %.

## Transactions

| Route | Body |
| --- | --- |
| `GET /txs?limit=&cursor=&type=pq\|legacy\|failed\|contract-creation\|token&method=` | page of `Tx` |
| `GET /tx/:hash` | `transaction: Tx & { input, gas, maxFeePerGas, maxPriorityFeePerGas, decoded?, logs: Log[], tokenTransfers: Transfer[], confirmations, pq?: {…, publicKey, signature} }` |

`Tx`: `hash, blockNumber, blockHash, transactionIndex, timestamp, from, fromLabel, to, toLabel, value, nonce, type, typeLabel, status ("0x1"/"0x0"), success, gasUsed, gasPrice, effectiveGasPrice, feeWei, contractAddress, method, selector, tags[], logCount, pq?`.
`pq` is present for type `0x4d` (`MinervaPQTxV1`): `account, factorySalt, algorithm, algorithmLabel ("ML-DSA-65"), policyVersion, publicKeyCommitment (keccak256 of the public key), publicKeyBytes, signatureBytes`; the detail route adds the raw `publicKey` and `signature`.
`decoded` is `{functionName, signature, args}` when the selector matches a known contract ABI.

## Events (logs)

| Route | Body |
| --- | --- |
| `GET /events?limit=&cursor=&type=&address=` | page of `Log` (also under the legacy key `events`) |

`Log`: `id ("<txHash>:<logIndex>"), type, eventName, address, addressLabel, blockNumber, transactionHash, transactionIndex, logIndex, timestamp, topics[], data, tags[], decoded?, args?`.
`type` is one of the Minerva system events (`AccountCreated, ExecutedPQ, PQKeyRotated, TreasuryTransferred, PolicyRecorded, TreasuryReceived`), a token event (`Erc20Transfer, Erc721Transfer, Erc1155TransferSingle, Erc1155TransferBatch`) or `ContractLog`. `decoded` holds the v1 field names the proof verifier expects; `args` holds the ABI-decoded arguments by name.

## Addresses

| Route | Body |
| --- | --- |
| `GET /addresses?limit=&cursor=&filter=contracts` | page of address summaries |
| `GET /address/:address` | summary + the 25 most recent `transactions` and `events` (legacy wallet shape), `tokenBalances`, `live` |
| `GET /address/:address/txs` | page of `Tx & { roles[] }` |
| `GET /address/:address/logs` | page of `Log` |
| `GET /address/:address/transfers?contract=` | page of `Transfer` |
| `GET /address/:address/tokens` | `items: [{contract, tokenId, balance, lastBlock, token}]` |
| `GET /address/:address/assets` | legacy wallet discovery: `erc20[], erc721[], erc1155[]` of `{contract, standard, transferCount, lastBlock, tokenIds?, name, symbol, decimals, balance?}` |
| `GET /address/:address/live` | `balanceWei, hasCode, codeSize, nonce, accountControl {exists, deployed, commitment, algorithm, policyVersion, controlRuleActive}` read from the node (5 s cache) |

Summary fields: `address, label, name, tags[], firstSeenBlock, lastSeenBlock, txCount, logCount, transferCount, minedBlocks, isContract, creator, creationTx, creationBlock, pqAccount?, token?, verified?`.

## Tokens

| Route | Body |
| --- | --- |
| `GET /tokens?limit=&cursor=&standard=erc20\|erc721\|erc1155` | page of `Token` |
| `GET /token/:address` | `token: Token & { verified }` |
| `GET /token/:address/holders` | page of `{holder, holderLabel, tokenId, balance, lastBlock}` |
| `GET /token/:address/transfers` | page of `Transfer` |
| `GET /transfers` | page of `Transfer` across all tokens |

`Token`: `address, standard, name, symbol, decimals, totalSupply, transferCount, holderCount, firstBlock, lastBlock, label`.
`Transfer`: `id, contract, standard, from, fromLabel, to, toLabel, value, tokenId, blockNumber, logIndex, transactionHash, timestamp, token`.
Balances are derived from Transfer events; `totalSupply` is read from the contract.

## PQ accounts

| Route | Body |
| --- | --- |
| `GET /accounts?limit=&cursor=` | page of `PqAccount` |
| `GET /accounts/:address` | `account: PqAccount & { rotations: Log[], recentPqTransactions: Tx[] }` |

`PqAccount`: `address, label, pqPublicKeyCommitment, algorithm, algorithmLabel, policyVersion, createdBlock, createdTx, factorySalt, pqTransactionCount, executePQCount, rotationCount, firstBlock, lastBlock`.
An address appears here when it signed a `MinervaPQTxV1` or when a `MinervaAccount` was created for it.

## Contracts and verification

| Route | Body |
| --- | --- |
| `GET /contracts?limit=&cursor=` | page of `{address, label, creator, creationTx, creationBlock, txCount, logCount, verified?, token?, tags}` |
| `GET /contracts/verified` | page of `Verified` |
| `GET /contracts/compilers` | `latestRelease`, `releases {"0.8.24": "soljson-v0.8.24+commit.e11b9ed9.js", …}` |
| `GET /contracts/:address?sources=0` | `contract: AddressSummary & { live, verified: Verified & { sources, settings, standardJsonInput } }` |
| `POST /contracts/:address/verify` | body `{compilerVersion, contractName, standardJsonInput, constructorArgs?}` → `verified: Verified` or `422 {error, details}` |

`Verified`: `address, name, sourcePath, compilerVersion, evmVersion, optimizer, optimizerRuns, match ("full" or "partial"), abi, constructorArgs, runtimeBytecodeHash, verifiedAt`.

Verification recompiles the standard JSON input with the requested release of solc, masks immutable
references, and compares the result with `eth_getCode`. A `full` match is byte-exact; `partial` means
only the CBOR metadata trailer differs. Foundry emits the input with
`forge verify-contract --show-standard-json-input <address> <path>:<Name>`; `compilerVersion` is
`0.8.24` or `v0.8.24+commit.e11b9ed9`. Constructor arguments are recovered from the creation
transaction when the indexer saw it. Limited to 20 attempts per client per hour.

## Proofs

Unchanged from indexer v1 and checked by `@minerva/proof-verifier`:
`GET /proofs/pq-accounts`, `/proofs/pq-accounts/:address[?bundle=1]`, `/proofs/faucet`,
`/proofs/faucet/:txHash[?bundle=1]`, `/proofs/admin-vaults`, `/proofs/admin-vaults/:vault[?bundle=1]`.

Response shapes:

| Route | Body |
| --- | --- |
| `/proofs/pq-accounts` | `{ exactClaim, claim, accounts: PqAccountProof[] }` |
| `/proofs/pq-accounts/:address` | `{ account: PqAccountProof, bundle }` |
| `/proofs/faucet` | `{ faucetAddress, exactClaim, claimCount, pqTreasuryTopUpCount, hasPQTreasuryTopUp, boundary, claims: FaucetClaimProof[], treasuryTopUps: Event[] }` |
| `/proofs/faucet/:txHash` | `{ claim: FaucetClaimProof, bundle }` |
| `/proofs/admin-vaults` | `{ exactClaim, boundary, vaults: AdminVaultProof[] }` |
| `/proofs/admin-vaults/:vault` | `{ vault: AdminVaultProof, bundle }` |

`FaucetClaimProof` carries `txHash, blockNumber, recipient, amountWei, status, hasPriorPQTreasuryTopUp,
hasPriorPoWMinerReward, treasuryFundingSource` (`pq-admin-treasury-top-up`, `pow-miner-rewards-to-pq-treasury`
or `unproven`) plus the matching `pqTreasuryTopUp` event or `pqMinerRewardBlock`. `AdminVaultProof` carries
`vault, controller, actionCount, firstBlock, lastBlock, legacyEOAControl: false, boundary, actions: Event[]`.
`bundle` is the downloadable proof bundle (`?bundle=1` returns it as an attachment); its `version` is
`minerva-<profile>-proof-v1`. Detail routes answer 404 when the subject is not indexed.

## Running

```
MINERVA_NETWORK=minerva-testnet MINERVA_RPC_URL=http://127.0.0.1:8545 pnpm --filter @minerva/indexer dev
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `MINERVA_INDEXER_PORT` | 18549 | listen port |
| `MINERVA_INDEXER_DATA_DIR` | `data/indexer/<network>` | holds `index.sqlite` and the solc cache |
| `MINERVA_INDEXER_POLL_MS` | 4000 | poll interval once caught up |
| `MINERVA_INDEXER_BATCH_BLOCKS` | 64 | blocks per JSON-RPC batch while catching up |
| `MINERVA_INDEXER_REORG_DEPTH` | 12 | recent blocks re-checked every poll |
| `MINERVA_INDEXER_RESET` | | `1` drops the store on start |
| `MINERVA_INDEXER_VERIFY` | | `0` disables contract verification |
| `MINERVA_INDEXER_LABELS` | | JSON object `{address: label}` merged into the built-in labels |
| `MINERVA_FAUCET_ADDRESS` | devnet faucet | the faucet treasury (faucet-claim classification and proofs) |

A schema change (`SCHEMA_VERSION` in `src/db.ts`) or a chain-id change rebuilds the store from
block 0. Reorgs are detected by comparing stored hashes of the last `REORG_DEPTH` blocks and roll the
affected blocks back before re-indexing. Known contract ABIs come from
`src/abis.generated.ts` (`node scripts/explorer/generate-indexer-abis.mjs`).
