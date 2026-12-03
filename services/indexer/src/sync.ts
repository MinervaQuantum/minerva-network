import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { config, labelFor } from "./config.js";
import { db, deleteFromBlock, getMeta, setMeta, stmt, transaction } from "./db.js";
import {
  ERC_METADATA_ABI,
  classifyLog,
  classifyTransaction,
  decodeCalldata,
  normalizeAddress,
  pqFields,
  unique,
  type ClassifiedLog,
  type TokenMovement,
  type TokenStandard,
} from "./decode.js";
import { hexToBigInt, hexToNumber, rpc, rpcBatch, toHexQuantity, type RpcBlock, type RpcReceipt, type RpcTransaction } from "./rpc.js";

const ZERO = "0x0000000000000000000000000000000000000000";

export interface SyncState {
  lastIndexedBlock: number;
  lastIndexedHash?: string;
  head: number;
  syncing: boolean;
  startedAt: string;
  lastPollAt?: string;
  lastError?: string;
  blocksPerSecond?: number;
  reorgs: number;
}

export const syncState: SyncState = {
  lastIndexedBlock: Number(getMetaSafe("lastIndexedBlock") ?? -1),
  lastIndexedHash: getMetaSafe("lastIndexedHash"),
  head: -1,
  syncing: false,
  startedAt: new Date().toISOString(),
  reorgs: Number(getMetaSafe("reorgs") ?? 0),
};

function getMetaSafe(key: string) {
  try {
    return getMeta(key);
  } catch {
    return undefined;
  }
}

export function refreshSyncStateFromDb() {
  syncState.lastIndexedBlock = Number(getMeta("lastIndexedBlock") ?? -1);
  syncState.lastIndexedHash = getMeta("lastIndexedHash");
  syncState.reorgs = Number(getMeta("reorgs") ?? 0);
}

function now() {
  return new Date().toISOString();
}

function dayOf(timestamp: number) {
  return new Date(timestamp * 1000).toISOString().slice(0, 10);
}

// ----- row writers -----

function upsertAddress(address: string, blockNumber: number, tags: string[], counters: { tx?: number; log?: number; transfer?: number } = {}) {
  stmt(
    `INSERT INTO addresses (address, first_seen_block, last_seen_block, tx_count, log_count, transfer_count, name, tags)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(address) DO UPDATE SET
       first_seen_block = MIN(first_seen_block, excluded.first_seen_block),
       last_seen_block = MAX(last_seen_block, excluded.last_seen_block),
       tx_count = tx_count + excluded.tx_count,
       log_count = log_count + excluded.log_count,
       transfer_count = transfer_count + excluded.transfer_count,
       name = COALESCE(name, excluded.name),
       tags = (SELECT json_group_array(DISTINCT value) FROM (SELECT value FROM json_each(addresses.tags) UNION SELECT value FROM json_each(excluded.tags)))`,
  ).run(address, blockNumber, blockNumber, counters.tx ?? 0, counters.log ?? 0, counters.transfer ?? 0, labelFor(address) ?? null, JSON.stringify(unique(tags)));
}

function markContract(address: string, creator: string | undefined, creationTx: string | undefined, creationBlock: number) {
  stmt(
    `INSERT INTO addresses (address, first_seen_block, last_seen_block, is_contract, creator, creation_tx, creation_block, name, tags)
     VALUES (?, ?, ?, 1, ?, ?, ?, ?, '["contract"]')
     ON CONFLICT(address) DO UPDATE SET
       is_contract = 1,
       creator = COALESCE(addresses.creator, excluded.creator),
       creation_tx = COALESCE(addresses.creation_tx, excluded.creation_tx),
       creation_block = COALESCE(addresses.creation_block, excluded.creation_block),
       tags = (SELECT json_group_array(DISTINCT value) FROM (SELECT value FROM json_each(addresses.tags) UNION SELECT value FROM json_each(excluded.tags)))`,
  ).run(address, creationBlock, creationBlock, creator ?? null, creationTx ?? null, creationBlock, labelFor(address) ?? null);
}

const pendingTokenMetadata = new Set<string>();

function applyMovement(contract: string, movement: TokenMovement, log: ClassifiedLog, timestamp: number) {
  const tokenId = movement.standard === "erc20" ? "" : movement.tokenId ?? "";
  const value = BigInt(movement.value ?? "0");
  const id = `${log.id}:${tokenId}:${movement.from}:${movement.to}`;
  stmt(
    `INSERT OR IGNORE INTO token_transfers (id, contract, standard, from_addr, to_addr, value, token_id, block_number, log_index, tx_hash, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, contract, movement.standard, movement.from, movement.to, value.toString(), movement.standard === "erc20" ? null : tokenId, log.blockNumber, log.logIndex, log.transactionHash, timestamp);

  const exists = stmt("SELECT 1 FROM tokens WHERE address = ?").get(contract);
  stmt(
    `INSERT INTO tokens (address, standard, transfer_count, first_block, last_block) VALUES (?, ?, 1, ?, ?)
     ON CONFLICT(address) DO UPDATE SET transfer_count = transfer_count + 1, last_block = MAX(last_block, excluded.last_block)`,
  ).run(contract, movement.standard, log.blockNumber, log.blockNumber);
  if (!exists) pendingTokenMetadata.add(contract);

  for (const [holder, delta] of [
    [movement.from, -value],
    [movement.to, value],
  ] as Array<[string, bigint]>) {
    if (holder === ZERO) continue;
    const row = stmt("SELECT balance FROM token_balances WHERE contract = ? AND holder = ? AND token_id = ?").get(contract, holder, tokenId) as { balance: string } | undefined;
    const next = BigInt(row?.balance ?? "0") + delta;
    stmt(
      `INSERT INTO token_balances (contract, holder, token_id, balance, last_block) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(contract, holder, token_id) DO UPDATE SET balance = excluded.balance, last_block = excluded.last_block`,
    ).run(contract, holder, tokenId, next.toString(), log.blockNumber);
    upsertAddress(holder, log.blockNumber, ["token-holder"], { transfer: 1 });
  }
}

function recordPqAccount(params: {
  address: string;
  blockNumber: number;
  txHash: string;
  commitment?: string;
  algorithm?: number;
  policyVersion?: number;
  factorySalt?: string;
  created?: boolean;
  execute?: boolean;
  rotation?: boolean;
  pqTx?: boolean;
}) {
  stmt(
    `INSERT INTO pq_accounts (address, commitment, algorithm, policy_version, created_block, created_tx, factory_salt, pq_tx_count, execute_count, rotation_count, first_block, last_block)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(address) DO UPDATE SET
       commitment = COALESCE(excluded.commitment, pq_accounts.commitment),
       algorithm = COALESCE(excluded.algorithm, pq_accounts.algorithm),
       policy_version = COALESCE(excluded.policy_version, pq_accounts.policy_version),
       created_block = COALESCE(pq_accounts.created_block, excluded.created_block),
       created_tx = COALESCE(pq_accounts.created_tx, excluded.created_tx),
       factory_salt = COALESCE(pq_accounts.factory_salt, excluded.factory_salt),
       pq_tx_count = pq_accounts.pq_tx_count + excluded.pq_tx_count,
       execute_count = pq_accounts.execute_count + excluded.execute_count,
       rotation_count = pq_accounts.rotation_count + excluded.rotation_count,
       first_block = MIN(pq_accounts.first_block, excluded.first_block),
       last_block = MAX(pq_accounts.last_block, excluded.last_block)`,
  ).run(
    params.address,
    params.commitment ?? null,
    params.algorithm ?? null,
    params.policyVersion ?? null,
    params.created ? params.blockNumber : null,
    params.created ? params.txHash : null,
    params.factorySalt ?? null,
    params.pqTx ? 1 : 0,
    params.execute ? 1 : 0,
    params.rotation ? 1 : 0,
    params.blockNumber,
    params.blockNumber,
  );
  upsertAddress(params.address, params.blockNumber, ["pq-account"]);
}

function insertLog(log: ClassifiedLog, timestamp: number) {
  stmt(
    `INSERT OR REPLACE INTO logs (id, block_number, tx_hash, tx_index, log_index, timestamp, address, topic0, topic1, topic2, topic3, data, type, event_name, tags, decoded, args)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    log.id,
    log.blockNumber,
    log.transactionHash,
    log.transactionIndex,
    log.logIndex,
    timestamp,
    log.address,
    log.topics[0] ?? null,
    log.topics[1] ?? null,
    log.topics[2] ?? null,
    log.topics[3] ?? null,
    log.data,
    log.type,
    log.eventName ?? null,
    JSON.stringify(log.tags),
    log.decoded ? JSON.stringify(log.decoded) : null,
    log.args ? JSON.stringify(log.args) : null,
  );
  for (const participant of log.participants) {
    stmt("INSERT OR IGNORE INTO address_logs (address, block_number, log_index, log_id) VALUES (?, ?, ?, ?)").run(participant, log.blockNumber, log.logIndex, log.id);
    const role = participant === log.address ? "contract-log" : "event-participant";
    upsertAddress(participant, log.blockNumber, [role, ...log.tags], { log: 1 });
  }
  // A log emitter is a contract even when its creation predates the index (genesis contracts).
  stmt("UPDATE addresses SET is_contract = 1 WHERE address = ?").run(log.address);
  for (const movement of log.movements) applyMovement(log.address, movement, log, timestamp);

  if (log.type === "AccountCreated" && log.decoded?.account) {
    recordPqAccount({ address: log.decoded.account, blockNumber: log.blockNumber, txHash: log.transactionHash, commitment: log.decoded.pqPublicKeyCommitment, factorySalt: log.decoded.salt, created: true });
    // The factory deployed a MinervaAccount at this address: a contract with a known name.
    markContract(log.decoded.account, log.address, log.transactionHash, log.blockNumber);
    stmt("UPDATE addresses SET name = COALESCE(name, 'MinervaAccount (PQ smart account)') WHERE address = ?").run(log.decoded.account);
    upsertAddress(log.decoded.account, log.blockNumber, ["minerva-account"]);
  }
  if (log.type === "ExecutedPQ") recordPqAccount({ address: log.address, blockNumber: log.blockNumber, txHash: log.transactionHash, execute: true });
  if (log.type === "PQKeyRotated") recordPqAccount({ address: log.address, blockNumber: log.blockNumber, txHash: log.transactionHash, commitment: log.decoded?.newPublicKeyCommitment, rotation: true });
}

function ingestTransaction(block: RpcBlock, blockNumber: number, timestamp: number, tx: RpcTransaction, receipt: RpcReceipt) {
  const txIndex = hexToNumber(receipt.transactionIndex ?? tx.transactionIndex) ?? 0;
  const hash = tx.hash.toLowerCase();
  const logs = (receipt.logs ?? []).map((log) => classifyLog(log, blockNumber, hash, txIndex));
  const decoded = decodeCalldata(tx.input);
  const tags = classifyTransaction(tx, receipt, logs, decoded);
  const from = normalizeAddress(receipt.from ?? tx.from);
  const to = normalizeAddress(receipt.to ?? tx.to);
  const contractAddress = normalizeAddress(receipt.contractAddress);
  const pq = pqFields(tx);
  const gasUsed = hexToNumber(receipt.gasUsed) ?? 0;
  const effectiveGasPrice = hexToBigInt(receipt.effectiveGasPrice ?? tx.gasPrice);
  const type = hexToNumber(tx.type) ?? 0;
  const status = receipt.status === undefined ? null : receipt.status === "0x0" ? 0 : 1;

  stmt(
    `INSERT OR REPLACE INTO transactions (hash, block_number, block_hash, tx_index, timestamp, from_addr, to_addr, value, nonce, input, selector, method, gas, gas_price, max_fee, max_priority_fee, type, status, gas_used, effective_gas_price, fee_wei, contract_address, pq_account, pq_factory_salt, pq_algorithm, pq_policy_version, pq_public_key_commitment, pq_public_key_bytes, pq_signature_bytes, decoded, tags, log_count, indexed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    hash,
    blockNumber,
    (receipt.blockHash ?? tx.blockHash ?? block.hash)?.toLowerCase() ?? null,
    txIndex,
    timestamp,
    from ?? null,
    to ?? null,
    hexToBigInt(tx.value).toString(),
    hexToNumber(tx.nonce) ?? null,
    tx.input ?? "0x",
    tx.input && tx.input.length >= 10 ? tx.input.slice(0, 10).toLowerCase() : null,
    decoded?.functionName ?? null,
    hexToNumber(tx.gas) ?? null,
    tx.gasPrice ? hexToBigInt(tx.gasPrice).toString() : null,
    tx.maxFeePerGas ? hexToBigInt(tx.maxFeePerGas).toString() : null,
    tx.maxPriorityFeePerGas ? hexToBigInt(tx.maxPriorityFeePerGas).toString() : null,
    type,
    status,
    gasUsed,
    effectiveGasPrice.toString(),
    (effectiveGasPrice * BigInt(gasUsed)).toString(),
    contractAddress ?? null,
    pq?.account ?? null,
    pq?.factorySalt ?? null,
    pq?.algorithm ?? null,
    pq?.policyVersion ?? null,
    pq?.publicKeyCommitment ?? null,
    pq?.publicKeyBytes ?? null,
    pq?.signatureBytes ?? null,
    decoded ? JSON.stringify(decoded) : null,
    JSON.stringify(tags),
    logs.length,
    now(),
  );
  if (pq && (pq.publicKey || pq.signature)) {
    stmt("INSERT OR REPLACE INTO pq_payloads (hash, public_key, signature) VALUES (?, ?, ?)").run(hash, pq.publicKey ?? null, pq.signature ?? null);
  }

  const roles = new Map<string, string[]>();
  const addRole = (address: string | undefined, role: string) => {
    if (!address) return;
    roles.set(address, [...(roles.get(address) ?? []), role]);
  };
  addRole(from, "sender");
  addRole(to, "recipient");
  addRole(contractAddress, "created");
  if (pq?.account && pq.account !== from) addRole(pq.account, "pq-account");
  for (const [address, addressRoles] of roles) {
    stmt("INSERT OR REPLACE INTO address_txs (address, block_number, tx_index, tx_hash, roles) VALUES (?, ?, ?, ?, ?)").run(address, blockNumber, txIndex, hash, JSON.stringify(unique(addressRoles)));
    upsertAddress(address, blockNumber, [...addressRoles, ...tags], { tx: 1 });
  }
  if (contractAddress) markContract(contractAddress, from, hash, blockNumber);
  if (pq?.account) {
    recordPqAccount({ address: pq.account, blockNumber, txHash: hash, commitment: pq.publicKeyCommitment, algorithm: pq.algorithm, policyVersion: pq.policyVersion, factorySalt: pq.factorySalt, pqTx: true });
  }
  for (const log of logs) insertLog(log, timestamp);
}

function ingestBlock(block: RpcBlock, receipts: Map<string, RpcReceipt>) {
  const blockNumber = hexToNumber(block.number)!;
  const timestamp = hexToNumber(block.timestamp) ?? 0;
  const gasUsed = hexToNumber(block.gasUsed) ?? 0;
  const baseFee = hexToBigInt(block.baseFeePerGas);
  const baseFeeTotal = baseFee * BigInt(gasUsed);
  const burned = (baseFeeTotal * BigInt(config.baseFeeBurnBps)) / 10_000n;
  const txs = block.transactions.filter((tx): tx is RpcTransaction => typeof tx !== "string");

  stmt(
    `INSERT OR REPLACE INTO blocks (number, hash, parent_hash, timestamp, miner, difficulty, total_difficulty, gas_limit, gas_used, base_fee, size, nonce, extra_data, tx_count, burned_wei, miner_fee_wei, indexed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    blockNumber,
    block.hash.toLowerCase(),
    block.parentHash?.toLowerCase() ?? null,
    timestamp,
    normalizeAddress(block.miner) ?? null,
    block.difficulty ? hexToBigInt(block.difficulty).toString() : null,
    block.totalDifficulty ? hexToBigInt(block.totalDifficulty).toString() : null,
    hexToNumber(block.gasLimit) ?? null,
    gasUsed,
    block.baseFeePerGas ? baseFee.toString() : null,
    hexToNumber(block.size) ?? null,
    block.nonce ?? null,
    block.extraData ?? null,
    block.transactions.length,
    burned.toString(),
    (baseFeeTotal - burned).toString(),
    now(),
  );
  const miner = normalizeAddress(block.miner);
  if (miner) upsertAddress(miner, blockNumber, ["miner"]);

  for (const tx of txs) {
    const receipt = receipts.get(tx.hash.toLowerCase());
    if (!receipt) throw new Error(`receipt missing for ${tx.hash}`);
    ingestTransaction(block, blockNumber, timestamp, tx, receipt);
  }
}

// ----- token metadata -----

async function fetchTokenMetadata(addresses: string[]) {
  if (addresses.length === 0) return;
  const fields = ["name", "symbol", "decimals", "totalSupply"] as const;
  const calls = addresses.flatMap((address) =>
    fields.map((fn) => ({ method: "eth_call", params: [{ to: address, data: encodeFunctionData({ abi: ERC_METADATA_ABI, functionName: fn }) }, "latest"] })),
  );
  const results = await rpcBatch<string>(calls);
  addresses.forEach((address, index) => {
    const decode = <T>(fn: (typeof fields)[number], offset: number): T | undefined => {
      const raw = results[index * fields.length + offset];
      if (!raw || raw === "0x") return undefined;
      try {
        return decodeFunctionResult({ abi: ERC_METADATA_ABI, functionName: fn, data: raw as Hex }) as T;
      } catch {
        return undefined;
      }
    };
    const name = decode<string>("name", 0);
    const symbol = decode<string>("symbol", 1);
    const decimals = decode<number>("decimals", 2);
    const totalSupply = decode<bigint>("totalSupply", 3);
    stmt("UPDATE tokens SET name = ?, symbol = ?, decimals = ?, total_supply = ?, metadata_fetched_at = ? WHERE address = ?").run(
      name ?? null,
      symbol ?? null,
      decimals === undefined ? null : Number(decimals),
      totalSupply === undefined ? null : totalSupply.toString(),
      now(),
      address,
    );
    if (name || symbol) {
      stmt("UPDATE addresses SET name = COALESCE(name, ?) WHERE address = ?").run(symbol ? `${name ?? symbol} (${symbol})` : name, address);
    }
  });
}

/** Refreshes totalSupply for every known token (cheap; called after each poll that indexed transfers). */
export async function refreshTokenSupplies() {
  const rows = stmt("SELECT address FROM tokens WHERE standard = 'erc20'").all() as Array<{ address: string }>;
  if (rows.length === 0) return;
  const results = await rpcBatch<string>(
    rows.map((row) => ({ method: "eth_call", params: [{ to: row.address, data: encodeFunctionData({ abi: ERC_METADATA_ABI, functionName: "totalSupply" }) }, "latest"] })),
  );
  rows.forEach((row, index) => {
    const raw = results[index];
    if (!raw || raw === "0x") return;
    try {
      const supply = decodeFunctionResult({ abi: ERC_METADATA_ABI, functionName: "totalSupply", data: raw as Hex }) as bigint;
      stmt("UPDATE tokens SET total_supply = ? WHERE address = ?").run(supply.toString(), row.address);
    } catch {
      // not a standard token
    }
  });
}

export function recountHolders() {
  db().exec(
    `UPDATE tokens SET holder_count = (SELECT COUNT(DISTINCT holder) FROM token_balances b WHERE b.contract = tokens.address AND b.balance <> '0' AND b.balance NOT LIKE '-%')`,
  );
}

// ----- aggregates rebuild (after a reorg) -----

export function rebuildAggregates() {
  const target = db();
  target.exec("DELETE FROM token_balances");
  const transfers = target.prepare("SELECT contract, from_addr, to_addr, value, token_id, block_number FROM token_transfers ORDER BY block_number, log_index").all() as Array<{
    contract: string;
    from_addr: string;
    to_addr: string;
    value: string;
    token_id: string | null;
    block_number: number;
  }>;
  const balances = new Map<string, { contract: string; holder: string; tokenId: string; balance: bigint; block: number }>();
  for (const t of transfers) {
    const tokenId = t.token_id ?? "";
    for (const [holder, delta] of [
      [t.from_addr, -BigInt(t.value ?? "0")],
      [t.to_addr, BigInt(t.value ?? "0")],
    ] as Array<[string, bigint]>) {
      if (holder === ZERO) continue;
      const key = `${t.contract}:${holder}:${tokenId}`;
      const current = balances.get(key) ?? { contract: t.contract, holder, tokenId, balance: 0n, block: t.block_number };
      current.balance += delta;
      current.block = t.block_number;
      balances.set(key, current);
    }
  }
  const insert = target.prepare("INSERT INTO token_balances (contract, holder, token_id, balance, last_block) VALUES (?, ?, ?, ?, ?)");
  for (const b of balances.values()) insert.run(b.contract, b.holder, b.tokenId, b.balance.toString(), b.block);
  target.exec(`UPDATE tokens SET transfer_count = (SELECT COUNT(*) FROM token_transfers t WHERE t.contract = tokens.address),
    last_block = COALESCE((SELECT MAX(block_number) FROM token_transfers t WHERE t.contract = tokens.address), first_block)`);
  target.exec("DELETE FROM tokens WHERE transfer_count = 0");
  recountHolders();

  target.exec(`UPDATE addresses SET
    tx_count = (SELECT COUNT(*) FROM address_txs a WHERE a.address = addresses.address),
    log_count = (SELECT COUNT(*) FROM address_logs a WHERE a.address = addresses.address),
    transfer_count = (SELECT COUNT(*) FROM token_transfers t WHERE t.from_addr = addresses.address OR t.to_addr = addresses.address),
    last_seen_block = COALESCE((SELECT MAX(block_number) FROM address_txs a WHERE a.address = addresses.address), (SELECT MAX(block_number) FROM address_logs a WHERE a.address = addresses.address), first_seen_block)`);
  target.exec("DELETE FROM addresses WHERE first_seen_block > (SELECT COALESCE(MAX(number), -1) FROM blocks)");

  target.exec("DELETE FROM pq_accounts");
  const pqTxs = target.prepare("SELECT hash, block_number, pq_account, pq_public_key_commitment, pq_algorithm, pq_policy_version, pq_factory_salt FROM transactions WHERE pq_account IS NOT NULL ORDER BY block_number, tx_index").all() as Array<Record<string, string | number | null>>;
  for (const row of pqTxs) {
    recordPqAccount({
      address: String(row.pq_account),
      blockNumber: Number(row.block_number),
      txHash: String(row.hash),
      commitment: (row.pq_public_key_commitment as string | null) ?? undefined,
      algorithm: row.pq_algorithm === null ? undefined : Number(row.pq_algorithm),
      policyVersion: row.pq_policy_version === null ? undefined : Number(row.pq_policy_version),
      factorySalt: (row.pq_factory_salt as string | null) ?? undefined,
      pqTx: true,
    });
  }
  const pqLogs = target.prepare("SELECT type, address, block_number, tx_hash, decoded FROM logs WHERE type IN ('AccountCreated','ExecutedPQ','PQKeyRotated') ORDER BY block_number, log_index").all() as Array<{ type: string; address: string; block_number: number; tx_hash: string; decoded: string | null }>;
  for (const row of pqLogs) {
    const decoded = row.decoded ? (JSON.parse(row.decoded) as Record<string, string>) : {};
    if (row.type === "AccountCreated" && decoded.account) recordPqAccount({ address: decoded.account, blockNumber: row.block_number, txHash: row.tx_hash, commitment: decoded.pqPublicKeyCommitment, factorySalt: decoded.salt, created: true });
    if (row.type === "ExecutedPQ") recordPqAccount({ address: row.address, blockNumber: row.block_number, txHash: row.tx_hash, execute: true });
    if (row.type === "PQKeyRotated") recordPqAccount({ address: row.address, blockNumber: row.block_number, txHash: row.tx_hash, commitment: decoded.newPublicKeyCommitment, rotation: true });
  }
}

// ----- sync loop -----

async function fetchBlocks(from: number, to: number): Promise<RpcBlock[]> {
  const numbers = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const blocks = await rpcBatch<RpcBlock | null>(numbers.map((n) => ({ method: "eth_getBlockByNumber", params: [toHexQuantity(n), true] })));
  const result: RpcBlock[] = [];
  for (let i = 0; i < numbers.length; i++) {
    const block = blocks[i];
    if (!block?.hash) break; // the head moved below our target or the node is lagging; stop at the gap
    result.push(block);
  }
  return result;
}

async function fetchReceipts(blocks: RpcBlock[]): Promise<Map<string, RpcReceipt>> {
  const hashes = blocks.flatMap((block) => block.transactions.filter((tx): tx is RpcTransaction => typeof tx !== "string").map((tx) => tx.hash));
  const receipts = new Map<string, RpcReceipt>();
  for (let i = 0; i < hashes.length; i += 100) {
    const chunk = hashes.slice(i, i + 100);
    const results = await rpcBatch<RpcReceipt | null>(chunk.map((hash) => ({ method: "eth_getTransactionReceipt", params: [hash] })));
    results.forEach((receipt, index) => {
      if (receipt) receipts.set(chunk[index]!.toLowerCase(), receipt);
    });
  }
  return receipts;
}

/** Walks back from the last indexed block until the stored hash matches the chain; returns the first block to re-index. */
async function findReorgPoint(): Promise<number | undefined> {
  const last = syncState.lastIndexedBlock;
  if (last < 0) return undefined;
  const depth = Math.min(config.reorgDepth, last + 1);
  const numbers = Array.from({ length: depth }, (_, i) => last - i);
  const chainBlocks = await rpcBatch<RpcBlock | null>(numbers.map((n) => ({ method: "eth_getBlockByNumber", params: [toHexQuantity(n), false] })));
  for (let i = 0; i < numbers.length; i++) {
    const stored = stmt("SELECT hash FROM blocks WHERE number = ?").get(numbers[i]) as { hash: string } | undefined;
    const chainHash = chainBlocks[i]?.hash?.toLowerCase();
    if (!chainHash) return numbers[i]; // chain is shorter than our index: re-index from here
    if (stored?.hash === chainHash) return i === 0 ? undefined : numbers[i] + 1;
  }
  return Math.max(0, last - depth + 1);
}

function commitProgress(lastBlock: number, lastHash: string) {
  setMeta("lastIndexedBlock", String(lastBlock));
  setMeta("lastIndexedHash", lastHash);
  setMeta("updatedAt", now());
  syncState.lastIndexedBlock = lastBlock;
  syncState.lastIndexedHash = lastHash;
}

export async function syncOnce(): Promise<{ indexed: number; head: number }> {
  if (syncState.syncing) return { indexed: 0, head: syncState.head };
  syncState.syncing = true;
  let indexed = 0;
  const started = Date.now();
  try {
    const head = Number(BigInt(await rpc<string>("eth_blockNumber")));
    syncState.head = head;
    syncState.lastPollAt = now();

    const reorgFrom = await findReorgPoint();
    if (reorgFrom !== undefined) {
      console.log(JSON.stringify({ event: "reorg", chainId: config.chainId, from: reorgFrom, lastIndexed: syncState.lastIndexedBlock }));
      transaction(() => {
        deleteFromBlock(reorgFrom);
        rebuildAggregates();
        const prev = stmt("SELECT number, hash FROM blocks WHERE number = ?").get(reorgFrom - 1) as { number: number; hash: string } | undefined;
        if (prev) commitProgress(prev.number, prev.hash);
        else {
          setMeta("lastIndexedBlock", "-1");
          syncState.lastIndexedBlock = -1;
          syncState.lastIndexedHash = undefined;
        }
        syncState.reorgs += 1;
        setMeta("reorgs", String(syncState.reorgs));
      });
    }

    while (syncState.lastIndexedBlock < head) {
      const from = syncState.lastIndexedBlock + 1;
      const to = Math.min(head, from + config.batchBlocks - 1);
      const blocks = await fetchBlocks(from, to);
      if (blocks.length === 0) break;
      const receipts = await fetchReceipts(blocks);
      transaction(() => {
        for (const block of blocks) {
          const number = hexToNumber(block.number)!;
          const parent = block.parentHash?.toLowerCase();
          if (number > 0) {
            const stored = stmt("SELECT hash FROM blocks WHERE number = ?").get(number - 1) as { hash: string } | undefined;
            if (stored && parent && stored.hash !== parent) throw new Error(`parent mismatch at block ${number}; a reorg will be handled on the next poll`);
          }
          ingestBlock(block, receipts);
        }
        const last = blocks[blocks.length - 1]!;
        commitProgress(hexToNumber(last.number)!, last.hash.toLowerCase());
      });
      indexed += blocks.length;
      if (blocks.length < to - from + 1) break;
      if (pendingTokenMetadata.size > 0) {
        const pending = [...pendingTokenMetadata];
        pendingTokenMetadata.clear();
        await fetchTokenMetadata(pending).catch((error) => console.error(`[minerva-indexer] token metadata: ${String(error)}`));
      }
      if (indexed % (config.batchBlocks * 20) === 0) {
        console.log(JSON.stringify({ event: "sync_progress", chainId: config.chainId, lastIndexedBlock: syncState.lastIndexedBlock, head, blocksPerSecond: Math.round((indexed * 1000) / Math.max(1, Date.now() - started)) }));
      }
    }
    if (indexed > 0) {
      syncState.blocksPerSecond = Math.round((indexed * 1000) / Math.max(1, Date.now() - started));
      recountHolders();
      if (pendingTokenMetadata.size > 0) {
        const pending = [...pendingTokenMetadata];
        pendingTokenMetadata.clear();
        await fetchTokenMetadata(pending).catch(() => undefined);
      }
    }
    syncState.lastError = undefined;
    return { indexed, head };
  } catch (error) {
    syncState.lastError = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    syncState.syncing = false;
  }
}

let loopTimer: NodeJS.Timeout | undefined;

export function startSyncLoop() {
  const tick = async () => {
    try {
      const { indexed } = await syncOnce();
      if (indexed > 0 && indexed < config.batchBlocks) await refreshTokenSupplies().catch(() => undefined);
    } catch (error) {
      console.error(`[minerva-indexer] ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      // Catch up immediately while behind; otherwise wait for the next block.
      const behind = syncState.head - syncState.lastIndexedBlock > config.batchBlocks;
      loopTimer = setTimeout(tick, behind ? 10 : config.pollMs);
    }
  };
  void tick();
}

export function stopSyncLoop() {
  if (loopTimer) clearTimeout(loopTimer);
}

export function tokenStandardOf(value: string): TokenStandard | undefined {
  return value === "erc20" || value === "erc721" || value === "erc1155" ? value : undefined;
}
