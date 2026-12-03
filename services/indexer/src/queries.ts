import { MINERVA_PQ_TX_TYPE, config, labelFor, labels as configuredLabels, network } from "./config.js";
import { db, getMeta, stmt } from "./db.js";
import { normalizeAddress } from "./decode.js";
import { rpcBatch } from "./rpc.js";
import { syncState } from "./sync.js";

// ----- shared helpers -----

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
  total?: number;
}

export function clampLimit(value: string | null | undefined, fallback = 25, max = 100) {
  const parsed = Number(value ?? fallback);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(Math.floor(parsed), max);
}

/** Cursor = "<block>:<index>" of the last item served; the next page is strictly older. */
export function parseCursor(cursor: string | null | undefined): { block: number; index: number } | undefined {
  if (!cursor) return undefined;
  const [block, index] = cursor.split(":").map(Number);
  if (!Number.isFinite(block)) return undefined;
  return { block: block!, index: Number.isFinite(index) ? index! : Number.MAX_SAFE_INTEGER };
}

function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function txTypeLabel(type: number) {
  if (type === MINERVA_PQ_TX_TYPE) return "MinervaPQTxV1";
  if (type === 0) return "Legacy";
  if (type === 1) return "EIP-2930";
  if (type === 2) return "EIP-1559";
  if (type === 3) return "EIP-4844";
  if (type === 4) return "EIP-7702";
  return `0x${type.toString(16)}`;
}

export function pqAlgorithmLabel(algorithm: number | null | undefined) {
  if (algorithm === 1) return "ML-DSA-65";
  if (algorithm === null || algorithm === undefined) return undefined;
  return `algorithm ${algorithm}`;
}

// ----- row types -----

interface BlockRow {
  number: number;
  hash: string;
  parent_hash: string | null;
  timestamp: number;
  miner: string | null;
  difficulty: string | null;
  total_difficulty: string | null;
  gas_limit: number | null;
  gas_used: number;
  base_fee: string | null;
  size: number | null;
  nonce: string | null;
  extra_data: string | null;
  tx_count: number;
  burned_wei: string;
  miner_fee_wei: string;
  indexed_at: string;
}

interface TxRow {
  hash: string;
  block_number: number;
  block_hash: string | null;
  tx_index: number;
  timestamp: number;
  from_addr: string | null;
  to_addr: string | null;
  value: string;
  nonce: number | null;
  input: string | null;
  selector: string | null;
  method: string | null;
  gas: number | null;
  gas_price: string | null;
  max_fee: string | null;
  max_priority_fee: string | null;
  type: number;
  status: number | null;
  gas_used: number | null;
  effective_gas_price: string | null;
  fee_wei: string | null;
  contract_address: string | null;
  pq_account: string | null;
  pq_factory_salt: string | null;
  pq_algorithm: number | null;
  pq_policy_version: number | null;
  pq_public_key_commitment: string | null;
  pq_public_key_bytes: number | null;
  pq_signature_bytes: number | null;
  decoded: string | null;
  tags: string;
  log_count: number;
  indexed_at: string;
}

interface LogRow {
  id: string;
  block_number: number;
  tx_hash: string;
  tx_index: number;
  log_index: number;
  timestamp: number;
  address: string;
  topic0: string | null;
  topic1: string | null;
  topic2: string | null;
  topic3: string | null;
  data: string | null;
  type: string;
  event_name: string | null;
  tags: string;
  decoded: string | null;
  args: string | null;
}

interface AddressRow {
  address: string;
  first_seen_block: number;
  last_seen_block: number;
  tx_count: number;
  log_count: number;
  transfer_count: number;
  is_contract: number;
  creator: string | null;
  creation_tx: string | null;
  creation_block: number | null;
  name: string | null;
  tags: string;
}

interface TokenRow {
  address: string;
  standard: string;
  name: string | null;
  symbol: string | null;
  decimals: number | null;
  total_supply: string | null;
  transfer_count: number;
  holder_count: number;
  first_block: number;
  last_block: number;
}

interface TransferRow {
  id: string;
  contract: string;
  standard: string;
  from_addr: string;
  to_addr: string;
  value: string | null;
  token_id: string | null;
  block_number: number;
  log_index: number;
  tx_hash: string;
  timestamp: number;
}

interface PqAccountRow {
  address: string;
  commitment: string | null;
  algorithm: number | null;
  policy_version: number | null;
  created_block: number | null;
  created_tx: string | null;
  factory_salt: string | null;
  pq_tx_count: number;
  execute_count: number;
  rotation_count: number;
  first_block: number;
  last_block: number;
}

interface VerifiedRow {
  address: string;
  name: string;
  source_path: string;
  compiler_version: string;
  evm_version: string | null;
  optimizer: number;
  optimizer_runs: number | null;
  match: string;
  abi: string;
  sources: string;
  settings: string;
  standard_json: string;
  constructor_args: string | null;
  runtime_bytecode_hash: string;
  verified_at: string;
}

// ----- mappers -----

export function mapBlock(row: BlockRow) {
  return {
    number: row.number,
    numberHex: `0x${row.number.toString(16)}`,
    hash: row.hash,
    parentHash: row.parent_hash,
    timestamp: row.timestamp,
    miner: row.miner,
    minerLabel: labelFor(row.miner),
    difficulty: row.difficulty,
    totalDifficulty: row.total_difficulty,
    gasLimit: row.gas_limit,
    gasUsed: row.gas_used,
    baseFeePerGas: row.base_fee,
    size: row.size,
    nonce: row.nonce,
    extraData: row.extra_data,
    transactionCount: row.tx_count,
    burnedWei: row.burned_wei,
    minerFeeWei: row.miner_fee_wei,
    indexedAt: row.indexed_at,
  };
}

export type BlockRecord = ReturnType<typeof mapBlock>;

function pqOf(row: TxRow) {
  if (row.type !== MINERVA_PQ_TX_TYPE) return undefined;
  return {
    account: row.pq_account,
    factorySalt: row.pq_factory_salt,
    algorithm: row.pq_algorithm,
    algorithmLabel: pqAlgorithmLabel(row.pq_algorithm),
    policyVersion: row.pq_policy_version,
    publicKeyCommitment: row.pq_public_key_commitment,
    publicKeyBytes: row.pq_public_key_bytes,
    signatureBytes: row.pq_signature_bytes,
  };
}

export function mapTxSummary(row: TxRow) {
  return {
    hash: row.hash,
    blockNumber: row.block_number,
    blockHash: row.block_hash,
    transactionIndex: row.tx_index,
    timestamp: row.timestamp,
    from: row.from_addr,
    fromLabel: labelFor(row.from_addr),
    to: row.to_addr,
    toLabel: labelFor(row.to_addr),
    value: row.value,
    nonce: row.nonce,
    type: row.type,
    typeLabel: txTypeLabel(row.type),
    /** Legacy hex status kept for the wallet ("0x1" success, "0x0" failed). */
    status: row.status === null ? undefined : row.status === 0 ? "0x0" : "0x1",
    success: row.status === null ? undefined : row.status !== 0,
    gasUsed: row.gas_used,
    gasPrice: row.gas_price,
    effectiveGasPrice: row.effective_gas_price,
    feeWei: row.fee_wei,
    contractAddress: row.contract_address,
    method: row.method,
    selector: row.selector,
    tags: parseJson<string[]>(row.tags, []),
    logCount: row.log_count,
    pq: pqOf(row),
  };
}

export type TxSummary = ReturnType<typeof mapTxSummary>;

export function mapLog(row: LogRow) {
  const topics = [row.topic0, row.topic1, row.topic2, row.topic3].filter((t): t is string => Boolean(t));
  return {
    id: row.id,
    type: row.type,
    eventName: row.event_name,
    address: row.address,
    addressLabel: labelFor(row.address),
    blockNumber: row.block_number,
    transactionHash: row.tx_hash,
    transactionIndex: row.tx_index,
    logIndex: row.log_index,
    timestamp: row.timestamp,
    topics,
    data: row.data ?? "0x",
    tags: parseJson<string[]>(row.tags, []),
    decoded: parseJson<Record<string, string> | undefined>(row.decoded, undefined),
    args: parseJson<Record<string, unknown> | undefined>(row.args, undefined),
  };
}

export type LogRecord = ReturnType<typeof mapLog>;

export function mapToken(row: TokenRow) {
  return {
    address: row.address,
    standard: row.standard,
    name: row.name,
    symbol: row.symbol,
    decimals: row.decimals,
    totalSupply: row.total_supply,
    transferCount: row.transfer_count,
    holderCount: row.holder_count,
    firstBlock: row.first_block,
    lastBlock: row.last_block,
    label: labelFor(row.address),
  };
}

export function mapTransfer(row: TransferRow, token?: ReturnType<typeof mapToken>) {
  return {
    id: row.id,
    contract: row.contract,
    standard: row.standard,
    from: row.from_addr,
    fromLabel: labelFor(row.from_addr),
    to: row.to_addr,
    toLabel: labelFor(row.to_addr),
    value: row.value,
    tokenId: row.token_id,
    blockNumber: row.block_number,
    logIndex: row.log_index,
    transactionHash: row.tx_hash,
    timestamp: row.timestamp,
    token: token ?? (tokenCache.get(row.contract) ?? loadToken(row.contract)),
  };
}

const tokenCache = new Map<string, ReturnType<typeof mapToken> | undefined>();
function loadToken(address: string) {
  const row = stmt("SELECT * FROM tokens WHERE address = ?").get(address) as TokenRow | undefined;
  const mapped = row ? mapToken(row) : undefined;
  if (mapped && mapped.name !== null) tokenCache.set(address, mapped);
  return mapped;
}
export function invalidateTokenCache() {
  tokenCache.clear();
}

export function mapPqAccount(row: PqAccountRow) {
  return {
    address: row.address,
    label: labelFor(row.address),
    pqPublicKeyCommitment: row.commitment,
    algorithm: row.algorithm,
    algorithmLabel: pqAlgorithmLabel(row.algorithm),
    policyVersion: row.policy_version,
    createdBlock: row.created_block,
    createdTx: row.created_tx,
    factorySalt: row.factory_salt,
    pqTransactionCount: row.pq_tx_count,
    executePQCount: row.execute_count,
    rotationCount: row.rotation_count,
    firstBlock: row.first_block,
    lastBlock: row.last_block,
  };
}

export function mapVerified(row: VerifiedRow, withSources = false) {
  return {
    address: row.address,
    name: row.name,
    sourcePath: row.source_path,
    compilerVersion: row.compiler_version,
    evmVersion: row.evm_version,
    optimizer: Boolean(row.optimizer),
    optimizerRuns: row.optimizer_runs,
    match: row.match,
    abi: parseJson<unknown[]>(row.abi, []),
    constructorArgs: row.constructor_args,
    runtimeBytecodeHash: row.runtime_bytecode_hash,
    verifiedAt: row.verified_at,
    ...(withSources
      ? {
          sources: parseJson<Record<string, { content: string }>>(row.sources, {}),
          settings: parseJson<Record<string, unknown>>(row.settings, {}),
          standardJsonInput: parseJson<Record<string, unknown>>(row.standard_json, {}),
        }
      : {}),
  };
}

// ----- status / stats -----

export function status() {
  const counts = stmt(
    `SELECT (SELECT COUNT(*) FROM blocks) AS blocks, (SELECT COUNT(*) FROM transactions) AS transactions, (SELECT COUNT(*) FROM logs) AS events, (SELECT COUNT(*) FROM addresses) AS addresses`,
  ).get() as { blocks: number; transactions: number; events: number; addresses: number };
  return {
    ok: true,
    network: config.networkName,
    chainId: config.chainId,
    rpcUrl: config.rpcUrl,
    storeFile: config.dbFile,
    pollMs: config.pollMs,
    lastIndexedBlock: syncState.lastIndexedBlock,
    lastIndexedHash: syncState.lastIndexedHash,
    head: syncState.head,
    lag: syncState.head >= 0 ? Math.max(0, syncState.head - syncState.lastIndexedBlock) : undefined,
    syncing: syncState.syncing,
    indexedBlockCount: counts.blocks,
    transactionCount: counts.transactions,
    eventCount: counts.events,
    addressCount: counts.addresses,
    reorgs: syncState.reorgs,
    blocksPerSecond: syncState.blocksPerSecond,
    lastError: syncState.lastError,
    startedAt: syncState.startedAt,
    updatedAt: getMeta("updatedAt") ?? null,
    verificationEnabled: config.verificationEnabled,
  };
}

let statsCache: { at: number; value: unknown } | undefined;

export function stats() {
  if (statsCache && Date.now() - statsCache.at < 5000) return statsCache.value;
  const head = stmt("SELECT * FROM blocks ORDER BY number DESC LIMIT 1").get() as BlockRow | undefined;
  const totals = stmt(
    `SELECT
      (SELECT COUNT(*) FROM blocks) AS blocks,
      (SELECT COUNT(*) FROM transactions) AS transactions,
      (SELECT COUNT(*) FROM transactions WHERE type = ${MINERVA_PQ_TX_TYPE}) AS pqTransactions,
      (SELECT COUNT(*) FROM transactions WHERE status = 0) AS failedTransactions,
      (SELECT COUNT(*) FROM addresses) AS addresses,
      (SELECT COUNT(*) FROM addresses WHERE is_contract = 1) AS contracts,
      (SELECT COUNT(*) FROM pq_accounts) AS pqAccounts,
      (SELECT COUNT(*) FROM tokens) AS tokens,
      (SELECT COUNT(*) FROM token_transfers) AS tokenTransfers,
      (SELECT COUNT(*) FROM logs) AS events,
      (SELECT COUNT(*) FROM verified_contracts) AS verifiedContracts,
      (SELECT COALESCE(SUM(gas_used), 0) FROM blocks) AS gasUsed`,
  ).get() as Record<string, number>;
  // SQLite SUM over TEXT would lose precision; sum the wei columns in JS over per-day totals.
  const burnedRows = stmt("SELECT burned_wei, miner_fee_wei FROM blocks WHERE burned_wei <> '0' OR miner_fee_wei <> '0'").all() as Array<{ burned_wei: string; miner_fee_wei: string }>;
  let burned = 0n;
  let minerFee = 0n;
  for (const row of burnedRows) {
    burned += BigInt(row.burned_wei);
    minerFee += BigInt(row.miner_fee_wei);
  }
  const recent = stmt("SELECT number, timestamp, difficulty, gas_used, tx_count FROM blocks ORDER BY number DESC LIMIT 101").all() as Array<{ number: number; timestamp: number; difficulty: string | null; gas_used: number; tx_count: number }>;
  let avgBlockTime: number | undefined;
  let avgDifficulty: bigint | undefined;
  if (recent.length >= 2) {
    const newest = recent[0]!;
    const oldest = recent[recent.length - 1]!;
    avgBlockTime = (newest.timestamp - oldest.timestamp) / (recent.length - 1);
    const sum = recent.reduce((acc, row) => acc + BigInt(row.difficulty ?? "0"), 0n);
    avgDifficulty = sum / BigInt(recent.length);
  }
  const dayAgo = Math.floor(Date.now() / 1000) - 86_400;
  const last24h = stmt(
    `SELECT COUNT(*) AS blocks, COALESCE(SUM(tx_count), 0) AS txs, COALESCE(SUM(gas_used), 0) AS gasUsed FROM blocks WHERE timestamp >= ?`,
  ).get(dayAgo) as { blocks: number; txs: number; gasUsed: number };
  const burned24 = stmt("SELECT burned_wei FROM blocks WHERE timestamp >= ? AND burned_wei <> '0'").all(dayAgo) as Array<{ burned_wei: string }>;
  const value = {
    network: { name: network.name, chainId: network.chainId, nativeCurrency: network.nativeCurrency, targetBlockTimeSeconds: (network as { targetBlockTimeSeconds?: number }).targetBlockTimeSeconds ?? null },
    head: head ? { number: head.number, hash: head.hash, timestamp: head.timestamp } : null,
    sync: { lastIndexedBlock: syncState.lastIndexedBlock, chainHead: syncState.head, syncing: syncState.syncing, lag: Math.max(0, syncState.head - syncState.lastIndexedBlock) },
    totals: {
      ...totals,
      burnedWei: burned.toString(),
      minerBaseFeeWei: minerFee.toString(),
      baseFeeBurnBps: config.baseFeeBurnBps,
    },
    recent: {
      sampleBlocks: recent.length,
      avgBlockTimeSeconds: avgBlockTime === undefined ? null : Math.round(avgBlockTime * 100) / 100,
      avgDifficulty: avgDifficulty?.toString() ?? null,
      hashrateEstimate: avgDifficulty !== undefined && avgBlockTime ? (Number(avgDifficulty) / avgBlockTime).toFixed(0) : null,
      avgGasUsed: recent.length ? Math.round(recent.reduce((a, r) => a + r.gas_used, 0) / recent.length) : null,
      blocksLast24h: last24h.blocks,
      transactionsLast24h: last24h.txs,
      gasUsedLast24h: last24h.gasUsed,
      burnedLast24hWei: burned24.reduce((acc, r) => acc + BigInt(r.burned_wei), 0n).toString(),
    },
    generatedAt: new Date().toISOString(),
  };
  statsCache = { at: Date.now(), value };
  return value;
}

let dailyCache: { at: number; key: string; value: unknown } | undefined;

export function dailyStats(days: number) {
  const key = String(days);
  if (dailyCache && dailyCache.key === key && Date.now() - dailyCache.at < 60_000) return dailyCache.value;
  const since = Math.floor(Date.now() / 1000) - days * 86_400;
  const blockRows = stmt(
    `SELECT date(timestamp, 'unixepoch') AS day, COUNT(*) AS blocks, SUM(tx_count) AS txs, SUM(gas_used) AS gasUsed,
            MIN(timestamp) AS firstTs, MAX(timestamp) AS lastTs, MIN(number) AS firstBlock, MAX(number) AS lastBlock
     FROM blocks WHERE timestamp >= ? GROUP BY day ORDER BY day`,
  ).all(since) as Array<{ day: string; blocks: number; txs: number; gasUsed: number; firstTs: number; lastTs: number; firstBlock: number; lastBlock: number }>;
  const burnedRows = stmt(`SELECT date(timestamp, 'unixepoch') AS day, burned_wei, difficulty FROM blocks WHERE timestamp >= ?`).all(since) as Array<{ day: string; burned_wei: string; difficulty: string | null }>;
  const burnedByDay = new Map<string, { burned: bigint; difficulty: bigint; n: number }>();
  for (const row of burnedRows) {
    const current = burnedByDay.get(row.day) ?? { burned: 0n, difficulty: 0n, n: 0 };
    current.burned += BigInt(row.burned_wei);
    current.difficulty += BigInt(row.difficulty ?? "0");
    current.n += 1;
    burnedByDay.set(row.day, current);
  }
  const txRows = stmt(
    `SELECT date(timestamp, 'unixepoch') AS day, SUM(CASE WHEN type = ${MINERVA_PQ_TX_TYPE} THEN 1 ELSE 0 END) AS pqTxs, SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS failedTxs
     FROM transactions WHERE timestamp >= ? GROUP BY day`,
  ).all(since) as Array<{ day: string; pqTxs: number; failedTxs: number }>;
  const txByDay = new Map(txRows.map((r) => [r.day, r]));
  const transferRows = stmt(`SELECT date(timestamp, 'unixepoch') AS day, COUNT(*) AS n FROM token_transfers WHERE timestamp >= ? GROUP BY day`).all(since) as Array<{ day: string; n: number }>;
  const transfersByDay = new Map(transferRows.map((r) => [r.day, r.n]));
  const newAddressRows = stmt(
    `SELECT date(b.timestamp, 'unixepoch') AS day, COUNT(*) AS n FROM addresses a JOIN blocks b ON b.number = a.first_seen_block WHERE b.timestamp >= ? GROUP BY day`,
  ).all(since) as Array<{ day: string; n: number }>;
  const newByDay = new Map(newAddressRows.map((r) => [r.day, r.n]));

  const value = {
    days: blockRows.map((row) => {
      const burned = burnedByDay.get(row.day);
      return {
        day: row.day,
        firstBlock: row.firstBlock,
        lastBlock: row.lastBlock,
        blocks: row.blocks,
        transactions: row.txs ?? 0,
        pqTransactions: txByDay.get(row.day)?.pqTxs ?? 0,
        failedTransactions: txByDay.get(row.day)?.failedTxs ?? 0,
        gasUsed: row.gasUsed ?? 0,
        burnedWei: burned?.burned.toString() ?? "0",
        avgDifficulty: burned && burned.n ? (burned.difficulty / BigInt(burned.n)).toString() : null,
        avgBlockTimeSeconds: row.blocks > 1 ? Math.round(((row.lastTs - row.firstTs) / (row.blocks - 1)) * 100) / 100 : null,
        tokenTransfers: transfersByDay.get(row.day) ?? 0,
        newAddresses: newByDay.get(row.day) ?? 0,
      };
    }),
    generatedAt: new Date().toISOString(),
  };
  dailyCache = { at: Date.now(), key, value };
  return value;
}

// ----- blocks -----

export function listBlocks(params: { before?: number; limit: number }): Page<BlockRecord> {
  const rows = (
    params.before === undefined
      ? stmt("SELECT * FROM blocks ORDER BY number DESC LIMIT ?").all(params.limit + 1)
      : stmt("SELECT * FROM blocks WHERE number < ? ORDER BY number DESC LIMIT ?").all(params.before, params.limit + 1)
  ) as BlockRow[];
  const items = rows.slice(0, params.limit).map(mapBlock);
  const total = (stmt("SELECT COUNT(*) AS n FROM blocks").get() as { n: number }).n;
  return { items, nextCursor: rows.length > params.limit ? String(items[items.length - 1]!.number) : null, total };
}

export function getBlock(idOrHash: string) {
  const row = (
    /^0x[0-9a-fA-F]{64}$/.test(idOrHash)
      ? stmt("SELECT * FROM blocks WHERE hash = ?").get(idOrHash.toLowerCase())
      : /^(0x[0-9a-fA-F]+|\d+)$/.test(idOrHash)
        ? stmt("SELECT * FROM blocks WHERE number = ?").get(idOrHash.startsWith("0x") ? Number(BigInt(idOrHash)) : Number(idOrHash))
        : undefined
  ) as BlockRow | undefined;
  if (!row) return undefined;
  const txs = stmt("SELECT * FROM transactions WHERE block_number = ? ORDER BY tx_index").all(row.number) as TxRow[];
  return { ...mapBlock(row), transactions: txs.map(mapTxSummary), transactionHashes: txs.map((t) => t.hash) };
}

// ----- transactions -----

export function listTransactions(params: { cursor?: { block: number; index: number }; limit: number; type?: "pq" | "legacy" | "failed" | "contract-creation" | "token"; method?: string }): Page<TxSummary> {
  const where: string[] = [];
  const args: unknown[] = [];
  if (params.cursor) {
    where.push("(block_number < ? OR (block_number = ? AND tx_index < ?))");
    args.push(params.cursor.block, params.cursor.block, params.cursor.index);
  }
  if (params.type === "pq") where.push(`type = ${MINERVA_PQ_TX_TYPE}`);
  if (params.type === "legacy") where.push(`type <> ${MINERVA_PQ_TX_TYPE}`);
  if (params.type === "failed") where.push("status = 0");
  if (params.type === "contract-creation") where.push("contract_address IS NOT NULL");
  if (params.type === "token") where.push(`EXISTS (SELECT 1 FROM json_each(tags) WHERE value = 'token-transfer' OR value = 'nft-transfer')`);
  if (params.method) {
    where.push("method = ?");
    args.push(params.method);
  }
  const sql = `SELECT * FROM transactions ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY block_number DESC, tx_index DESC LIMIT ?`;
  const rows = stmt(sql).all(...args, params.limit + 1) as TxRow[];
  const items = rows.slice(0, params.limit).map(mapTxSummary);
  const last = items[items.length - 1];
  const total = where.length === 0 ? (stmt("SELECT COUNT(*) AS n FROM transactions").get() as { n: number }).n : undefined;
  return { items, nextCursor: rows.length > params.limit && last ? `${last.blockNumber}:${last.transactionIndex}` : null, total };
}

export function getTransaction(hash: string) {
  const row = stmt("SELECT * FROM transactions WHERE hash = ?").get(hash.toLowerCase()) as TxRow | undefined;
  if (!row) return undefined;
  const logs = (stmt("SELECT * FROM logs WHERE tx_hash = ? ORDER BY log_index").all(row.hash) as LogRow[]).map(mapLog);
  const transfers = (stmt("SELECT * FROM token_transfers WHERE tx_hash = ? ORDER BY log_index").all(row.hash) as TransferRow[]).map((t) => mapTransfer(t));
  const payload = row.type === MINERVA_PQ_TX_TYPE ? (stmt("SELECT public_key, signature FROM pq_payloads WHERE hash = ?").get(row.hash) as { public_key: string | null; signature: string | null } | undefined) : undefined;
  const summary = mapTxSummary(row);
  const confirmations = syncState.lastIndexedBlock >= row.block_number ? syncState.lastIndexedBlock - row.block_number + 1 : 0;
  return {
    ...summary,
    input: row.input ?? "0x",
    maxFeePerGas: row.max_fee,
    maxPriorityFeePerGas: row.max_priority_fee,
    gas: row.gas,
    decoded: parseJson<{ functionName: string; signature: string; args: Record<string, unknown> } | undefined>(row.decoded, undefined),
    logs,
    tokenTransfers: transfers,
    confirmations,
    pq: summary.pq ? { ...summary.pq, publicKey: payload?.public_key ?? null, signature: payload?.signature ?? null } : undefined,
    indexedAt: row.indexed_at,
  };
}

// ----- logs / events -----

export function listEvents(params: { cursor?: { block: number; index: number }; limit: number; type?: string; address?: string }): Page<LogRecord> {
  const where: string[] = [];
  const args: unknown[] = [];
  if (params.cursor) {
    where.push("(block_number < ? OR (block_number = ? AND log_index < ?))");
    args.push(params.cursor.block, params.cursor.block, params.cursor.index);
  }
  if (params.type) {
    where.push("type = ?");
    args.push(params.type);
  }
  if (params.address) {
    where.push("address = ?");
    args.push(params.address.toLowerCase());
  }
  const rows = stmt(`SELECT * FROM logs ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY block_number DESC, log_index DESC LIMIT ?`).all(...args, params.limit + 1) as LogRow[];
  const items = rows.slice(0, params.limit).map(mapLog);
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > params.limit && last ? `${last.blockNumber}:${last.logIndex}` : null };
}

// ----- addresses -----

const liveCache = new Map<string, { at: number; value: LiveAddressState }>();

export interface LiveAddressState {
  balanceWei: string | null;
  hasCode: boolean | null;
  codeSize: number | null;
  nonce: number | null;
  accountControl: { exists: boolean; deployed: boolean; commitment: string; algorithm: number; policyVersion: number; controlRuleActive: boolean } | null;
}

export async function liveAddressState(address: string): Promise<LiveAddressState> {
  const cached = liveCache.get(address);
  if (cached && Date.now() - cached.at < 5000) return cached.value;
  const [balance, code, nonce, control] = await rpcBatch<unknown>([
    { method: "eth_getBalance", params: [address, "latest"] },
    { method: "eth_getCode", params: [address, "latest"] },
    { method: "eth_getTransactionCount", params: [address, "latest"] },
    { method: "minerva_getAccountControl", params: [address] },
  ]).catch(() => [undefined, undefined, undefined, undefined]);
  const codeHex = typeof code === "string" ? code : null;
  const ctl = control as { exists?: boolean; deployed?: boolean; commitment?: string; algorithm?: string; policyVersion?: string; controlRuleActive?: boolean } | undefined;
  const value: LiveAddressState = {
    balanceWei: typeof balance === "string" ? BigInt(balance).toString() : null,
    hasCode: codeHex === null ? null : codeHex !== "0x",
    codeSize: codeHex === null ? null : (codeHex.length - 2) / 2,
    nonce: typeof nonce === "string" ? Number(BigInt(nonce)) : null,
    accountControl: ctl
      ? {
          exists: Boolean(ctl.exists),
          deployed: Boolean(ctl.deployed),
          commitment: ctl.commitment ?? "0x",
          algorithm: ctl.algorithm ? Number(BigInt(ctl.algorithm)) : 0,
          policyVersion: ctl.policyVersion ? Number(BigInt(ctl.policyVersion)) : 0,
          controlRuleActive: Boolean(ctl.controlRuleActive),
        }
      : null,
  };
  liveCache.set(address, { at: Date.now(), value });
  return value;
}

export function addressRecord(address: string) {
  return stmt("SELECT * FROM addresses WHERE address = ?").get(address) as AddressRow | undefined;
}

export function mapAddress(row: AddressRow | undefined, address: string) {
  const pq = stmt("SELECT * FROM pq_accounts WHERE address = ?").get(address) as PqAccountRow | undefined;
  const token = stmt("SELECT * FROM tokens WHERE address = ?").get(address) as TokenRow | undefined;
  const verified = stmt("SELECT * FROM verified_contracts WHERE address = ?").get(address) as VerifiedRow | undefined;
  const minedBlocks = (stmt("SELECT COUNT(*) AS n FROM blocks WHERE miner = ?").get(address) as { n: number }).n;
  return {
    address,
    label: labelFor(address) ?? row?.name ?? verified?.name ?? undefined,
    name: row?.name ?? null,
    tags: parseJson<string[]>(row?.tags, []),
    firstSeenBlock: row?.first_seen_block ?? null,
    lastSeenBlock: row?.last_seen_block ?? null,
    txCount: row?.tx_count ?? 0,
    logCount: row?.log_count ?? 0,
    transferCount: row?.transfer_count ?? 0,
    minedBlocks,
    isContract: Boolean(row?.is_contract),
    creator: row?.creator ?? null,
    creationTx: row?.creation_tx ?? null,
    creationBlock: row?.creation_block ?? null,
    pqAccount: pq ? mapPqAccount(pq) : null,
    token: token ? mapToken(token) : null,
    verified: verified ? mapVerified(verified) : null,
  };
}

export function listAddressTransactions(address: string, params: { cursor?: { block: number; index: number }; limit: number }): Page<TxSummary & { roles: string[] }> {
  const args: unknown[] = [address];
  let where = "a.address = ?";
  if (params.cursor) {
    where += " AND (a.block_number < ? OR (a.block_number = ? AND a.tx_index < ?))";
    args.push(params.cursor.block, params.cursor.block, params.cursor.index);
  }
  const rows = stmt(
    `SELECT t.*, a.roles AS roles FROM address_txs a JOIN transactions t ON t.hash = a.tx_hash WHERE ${where} ORDER BY a.block_number DESC, a.tx_index DESC LIMIT ?`,
  ).all(...args, params.limit + 1) as Array<TxRow & { roles: string }>;
  const items = rows.slice(0, params.limit).map((row) => ({ ...mapTxSummary(row), roles: parseJson<string[]>(row.roles, []) }));
  const last = items[items.length - 1];
  const total = (stmt("SELECT COUNT(*) AS n FROM address_txs WHERE address = ?").get(address) as { n: number }).n;
  return { items, nextCursor: rows.length > params.limit && last ? `${last.blockNumber}:${last.transactionIndex}` : null, total };
}

export function listAddressLogs(address: string, params: { cursor?: { block: number; index: number }; limit: number }): Page<LogRecord> {
  const args: unknown[] = [address];
  let where = "a.address = ?";
  if (params.cursor) {
    where += " AND (a.block_number < ? OR (a.block_number = ? AND a.log_index < ?))";
    args.push(params.cursor.block, params.cursor.block, params.cursor.index);
  }
  const rows = stmt(`SELECT l.* FROM address_logs a JOIN logs l ON l.id = a.log_id WHERE ${where} ORDER BY a.block_number DESC, a.log_index DESC LIMIT ?`).all(...args, params.limit + 1) as LogRow[];
  const items = rows.slice(0, params.limit).map(mapLog);
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > params.limit && last ? `${last.blockNumber}:${last.logIndex}` : null };
}

export function listAddressTransfers(address: string, params: { cursor?: { block: number; index: number }; limit: number; contract?: string }) {
  const args: unknown[] = [address, address];
  let where = "(from_addr = ? OR to_addr = ?)";
  if (params.contract) {
    where += " AND contract = ?";
    args.push(params.contract.toLowerCase());
  }
  if (params.cursor) {
    where += " AND (block_number < ? OR (block_number = ? AND log_index < ?))";
    args.push(params.cursor.block, params.cursor.block, params.cursor.index);
  }
  const rows = stmt(`SELECT * FROM token_transfers WHERE ${where} ORDER BY block_number DESC, log_index DESC LIMIT ?`).all(...args, params.limit + 1) as TransferRow[];
  const items = rows.slice(0, params.limit).map((row) => mapTransfer(row));
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > params.limit && last ? `${last.blockNumber}:${last.logIndex}` : null };
}

export function addressTokenBalances(address: string) {
  const rows = stmt(
    `SELECT b.contract, b.token_id, b.balance, b.last_block, t.* FROM token_balances b JOIN tokens t ON t.address = b.contract WHERE b.holder = ? AND b.balance <> '0' ORDER BY t.standard, t.transfer_count DESC`,
  ).all(address) as Array<TransferRow & TokenRow & { contract: string; token_id: string; balance: string; last_block: number }>;
  return rows.map((row) => ({
    contract: row.contract,
    tokenId: row.token_id === "" ? null : row.token_id,
    balance: row.balance,
    lastBlock: row.last_block,
    token: mapToken({ ...row, address: row.contract }),
  }));
}

/** Legacy `/address/:a` body (wallet activity view) plus the new summary fields. */
export async function legacyAddressActivity(address: string) {
  const row = addressRecord(address);
  const txs = listAddressTransactions(address, { limit: 25 });
  const logs = listAddressLogs(address, { limit: 25 });
  const live = await liveAddressState(address);
  return {
    ...mapAddress(row, address),
    transactionHashes: txs.items.map((t) => t.hash),
    eventIds: logs.items.map((l) => l.id),
    transactions: txs.items,
    events: logs.items,
    tokenBalances: addressTokenBalances(address),
    live,
    indexedAt: getMeta("updatedAt") ?? null,
  };
}

interface AddressAssetContract {
  contract: string;
  standard: "erc20" | "erc721" | "erc1155";
  transferCount: number;
  lastBlock: number;
  tokenIds?: string[];
  name?: string | null;
  symbol?: string | null;
  decimals?: number | null;
  balance?: string | null;
}

/** Legacy `/address/:a/assets` body (wallet token discovery). */
export function addressAssets(address: string) {
  const rows = stmt(
    `SELECT tt.contract, tt.standard, COUNT(*) AS transferCount, MAX(tt.block_number) AS lastBlock, t.name, t.symbol, t.decimals
     FROM token_transfers tt LEFT JOIN tokens t ON t.address = tt.contract
     WHERE tt.from_addr = ? OR tt.to_addr = ? GROUP BY tt.contract, tt.standard ORDER BY lastBlock DESC`,
  ).all(address, address) as Array<{ contract: string; standard: AddressAssetContract["standard"]; transferCount: number; lastBlock: number; name: string | null; symbol: string | null; decimals: number | null }>;
  const balances = new Map<string, Array<{ token_id: string; balance: string }>>();
  for (const row of stmt("SELECT contract, token_id, balance FROM token_balances WHERE holder = ? AND balance <> '0'").all(address) as Array<{ contract: string; token_id: string; balance: string }>) {
    balances.set(row.contract, [...(balances.get(row.contract) ?? []), row]);
  }
  const buckets: Record<AddressAssetContract["standard"], AddressAssetContract[]> = { erc20: [], erc721: [], erc1155: [] };
  for (const row of rows) {
    const held = balances.get(row.contract) ?? [];
    const item: AddressAssetContract = {
      contract: row.contract,
      standard: row.standard,
      transferCount: row.transferCount,
      lastBlock: row.lastBlock,
      name: row.name,
      symbol: row.symbol,
      decimals: row.decimals,
    };
    if (row.standard === "erc20") item.balance = held[0]?.balance ?? "0";
    else item.tokenIds = held.map((h) => h.token_id).slice(-100);
    buckets[row.standard]?.push(item);
  }
  return { address, ...buckets, indexedAt: getMeta("updatedAt") ?? null };
}

export function listAddresses(params: { limit: number; cursor?: number; filter?: "contracts" | "pq" | "all" }) {
  const args: unknown[] = [];
  const where: string[] = [];
  if (params.filter === "contracts") where.push("is_contract = 1");
  if (params.cursor !== undefined) {
    where.push("last_seen_block < ?");
    args.push(params.cursor);
  }
  const rows = stmt(`SELECT * FROM addresses ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY last_seen_block DESC, address LIMIT ?`).all(...args, params.limit + 1) as AddressRow[];
  const items = rows.slice(0, params.limit).map((row) => ({
    address: row.address,
    label: labelFor(row.address) ?? row.name ?? undefined,
    isContract: Boolean(row.is_contract),
    txCount: row.tx_count,
    logCount: row.log_count,
    transferCount: row.transfer_count,
    firstSeenBlock: row.first_seen_block,
    lastSeenBlock: row.last_seen_block,
    creator: row.creator,
    creationTx: row.creation_tx,
    creationBlock: row.creation_block,
    tags: parseJson<string[]>(row.tags, []),
  }));
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > params.limit && last ? String(last.lastSeenBlock) : null };
}

export function listContracts(params: { limit: number; cursor?: number }) {
  const args: unknown[] = [];
  let where = "a.is_contract = 1";
  if (params.cursor !== undefined) {
    where += " AND COALESCE(a.creation_block, 0) < ?";
    args.push(params.cursor);
  }
  const rows = stmt(
    `SELECT a.*, v.name AS verified_name, v.compiler_version, v.match, t.standard AS token_standard, t.symbol AS token_symbol
     FROM addresses a LEFT JOIN verified_contracts v ON v.address = a.address LEFT JOIN tokens t ON t.address = a.address
     WHERE ${where} ORDER BY COALESCE(a.creation_block, 0) DESC, a.address LIMIT ?`,
  ).all(...args, params.limit + 1) as Array<AddressRow & { verified_name: string | null; compiler_version: string | null; match: string | null; token_standard: string | null; token_symbol: string | null }>;
  const items = rows.slice(0, params.limit).map((row) => ({
    address: row.address,
    label: labelFor(row.address) ?? row.name ?? row.verified_name ?? undefined,
    creator: row.creator,
    creationTx: row.creation_tx,
    creationBlock: row.creation_block,
    txCount: row.tx_count,
    logCount: row.log_count,
    verified: row.verified_name ? { name: row.verified_name, compilerVersion: row.compiler_version, match: row.match } : null,
    token: row.token_standard ? { standard: row.token_standard, symbol: row.token_symbol } : null,
    tags: parseJson<string[]>(row.tags, []),
  }));
  const last = items[items.length - 1];
  const total = (stmt("SELECT COUNT(*) AS n FROM addresses WHERE is_contract = 1").get() as { n: number }).n;
  return { items, nextCursor: rows.length > params.limit && last ? String(last.creationBlock ?? 0) : null, total };
}

// ----- tokens -----

export function listTokens(params: { limit: number; standard?: string; cursor?: number }) {
  const args: unknown[] = [];
  const where: string[] = [];
  if (params.standard) {
    where.push("standard = ?");
    args.push(params.standard);
  }
  const rows = stmt(`SELECT * FROM tokens ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY transfer_count DESC, address LIMIT ? OFFSET ?`).all(...args, params.limit + 1, params.cursor ?? 0) as TokenRow[];
  const items = rows.slice(0, params.limit).map(mapToken);
  const total = (stmt(`SELECT COUNT(*) AS n FROM tokens ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`).get(...args) as { n: number }).n;
  return { items, nextCursor: rows.length > params.limit ? String((params.cursor ?? 0) + params.limit) : null, total };
}

export function getToken(address: string) {
  const row = stmt("SELECT * FROM tokens WHERE address = ?").get(address) as TokenRow | undefined;
  if (!row) return undefined;
  const verified = stmt("SELECT * FROM verified_contracts WHERE address = ?").get(address) as VerifiedRow | undefined;
  return { ...mapToken(row), verified: verified ? mapVerified(verified) : null };
}

export function listTokenHolders(address: string, params: { limit: number; cursor?: number }) {
  const rows = stmt(
    `SELECT holder, token_id, balance, last_block FROM token_balances WHERE contract = ? AND balance <> '0' AND balance NOT LIKE '-%' ORDER BY LENGTH(balance) DESC, balance DESC, holder LIMIT ? OFFSET ?`,
  ).all(address, params.limit + 1, params.cursor ?? 0) as Array<{ holder: string; token_id: string; balance: string; last_block: number }>;
  const total = (stmt("SELECT COUNT(DISTINCT holder) AS n FROM token_balances WHERE contract = ? AND balance <> '0' AND balance NOT LIKE '-%'").get(address) as { n: number }).n;
  const items = rows.slice(0, params.limit).map((row) => ({ holder: row.holder, holderLabel: labelFor(row.holder), tokenId: row.token_id === "" ? null : row.token_id, balance: row.balance, lastBlock: row.last_block }));
  return { items, nextCursor: rows.length > params.limit ? String((params.cursor ?? 0) + params.limit) : null, total };
}

export function listTokenTransfers(params: { contract?: string; cursor?: { block: number; index: number }; limit: number }) {
  const args: unknown[] = [];
  const where: string[] = [];
  if (params.contract) {
    where.push("contract = ?");
    args.push(params.contract.toLowerCase());
  }
  if (params.cursor) {
    where.push("(block_number < ? OR (block_number = ? AND log_index < ?))");
    args.push(params.cursor.block, params.cursor.block, params.cursor.index);
  }
  const rows = stmt(`SELECT * FROM token_transfers ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY block_number DESC, log_index DESC LIMIT ?`).all(...args, params.limit + 1) as TransferRow[];
  const items = rows.slice(0, params.limit).map((row) => mapTransfer(row));
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > params.limit && last ? `${last.blockNumber}:${last.logIndex}` : null };
}

// ----- PQ accounts -----

export function listPqAccounts(params: { limit: number; cursor?: number }) {
  const args: unknown[] = [];
  let where = "";
  if (params.cursor !== undefined) {
    where = "WHERE last_block < ?";
    args.push(params.cursor);
  }
  const rows = stmt(`SELECT * FROM pq_accounts ${where} ORDER BY last_block DESC, address LIMIT ?`).all(...args, params.limit + 1) as PqAccountRow[];
  const items = rows.slice(0, params.limit).map(mapPqAccount);
  const last = items[items.length - 1];
  const total = (stmt("SELECT COUNT(*) AS n FROM pq_accounts").get() as { n: number }).n;
  return { items, nextCursor: rows.length > params.limit && last ? String(last.lastBlock) : null, total };
}

export function getPqAccount(address: string) {
  const row = stmt("SELECT * FROM pq_accounts WHERE address = ?").get(address) as PqAccountRow | undefined;
  if (!row) return undefined;
  const rotations = (stmt("SELECT * FROM logs WHERE type = 'PQKeyRotated' AND address = ? ORDER BY block_number DESC, log_index DESC LIMIT 50").all(address) as LogRow[]).map(mapLog);
  const pqTxs = (stmt(`SELECT * FROM transactions WHERE pq_account = ? ORDER BY block_number DESC, tx_index DESC LIMIT 25`).all(address) as TxRow[]).map(mapTxSummary);
  return { ...mapPqAccount(row), rotations, recentPqTransactions: pqTxs };
}

// ----- verified contracts -----

export function getVerified(address: string, withSources = false) {
  const row = stmt("SELECT * FROM verified_contracts WHERE address = ?").get(address) as VerifiedRow | undefined;
  return row ? mapVerified(row, withSources) : undefined;
}

export function listVerified(params: { limit: number; cursor?: number }) {
  const rows = stmt("SELECT * FROM verified_contracts ORDER BY verified_at DESC LIMIT ? OFFSET ?").all(params.limit + 1, params.cursor ?? 0) as VerifiedRow[];
  const items = rows.slice(0, params.limit).map((row) => mapVerified(row));
  const total = (stmt("SELECT COUNT(*) AS n FROM verified_contracts").get() as { n: number }).n;
  return { items, nextCursor: rows.length > params.limit ? String((params.cursor ?? 0) + params.limit) : null, total };
}

// ----- search -----

export function search(rawQuery: string) {
  const q = rawQuery.trim();
  const results: Array<Record<string, unknown>> = [];
  if (!q) return { query: q, results };
  const lower = q.toLowerCase();
  if (/^0x[0-9a-f]{64}$/.test(lower)) {
    const tx = stmt("SELECT hash, block_number FROM transactions WHERE hash = ?").get(lower) as { hash: string; block_number: number } | undefined;
    if (tx) results.push({ type: "transaction", id: tx.hash, blockNumber: tx.block_number });
    const block = stmt("SELECT number, hash FROM blocks WHERE hash = ?").get(lower) as { number: number; hash: string } | undefined;
    if (block) results.push({ type: "block", id: String(block.number), hash: block.hash });
    const pq = stmt("SELECT address FROM pq_accounts WHERE commitment = ?").get(lower) as { address: string } | undefined;
    if (pq) results.push({ type: "pq-account", id: pq.address, label: "PQ public key commitment" });
  } else if (/^0x[0-9a-f]{40}$/.test(lower)) {
    const address = addressRecord(lower);
    const token = stmt("SELECT standard, name, symbol FROM tokens WHERE address = ?").get(lower) as { standard: string; name: string | null; symbol: string | null } | undefined;
    const pq = stmt("SELECT 1 FROM pq_accounts WHERE address = ?").get(lower);
    results.push({
      type: token ? "token" : address?.is_contract ? "contract" : pq ? "pq-account" : "address",
      id: lower,
      label: labelFor(lower) ?? address?.name ?? (token ? `${token.name ?? ""} ${token.symbol ? `(${token.symbol})` : ""}`.trim() : undefined),
      known: Boolean(address),
    });
  } else if (/^\d+$/.test(q)) {
    const number = Number(q);
    const block = stmt("SELECT number, hash FROM blocks WHERE number = ?").get(number) as { number: number; hash: string } | undefined;
    if (block) results.push({ type: "block", id: String(block.number), hash: block.hash });
    else if (number <= syncState.head) results.push({ type: "block", id: String(number), pending: true });
  } else if (q.length >= 2) {
    const like = `%${q}%`;
    const tokens = stmt("SELECT address, name, symbol, standard FROM tokens WHERE name LIKE ? OR symbol LIKE ? ORDER BY transfer_count DESC LIMIT 10").all(like, like) as Array<{ address: string; name: string | null; symbol: string | null; standard: string }>;
    for (const token of tokens) results.push({ type: "token", id: token.address, label: `${token.name ?? token.address} ${token.symbol ? `(${token.symbol})` : ""}`.trim(), standard: token.standard });
    const named = stmt("SELECT address, name FROM addresses WHERE name LIKE ? LIMIT 10").all(like) as Array<{ address: string; name: string }>;
    for (const row of named) if (!results.some((r) => r.id === row.address)) results.push({ type: "address", id: row.address, label: row.name });
    const verified = stmt("SELECT address, name FROM verified_contracts WHERE name LIKE ? LIMIT 10").all(like) as Array<{ address: string; name: string }>;
    for (const row of verified) if (!results.some((r) => r.id === row.address)) results.push({ type: "contract", id: row.address, label: row.name });
    for (const [address, label] of Object.entries(labelsIndex())) {
      if (label.toLowerCase().includes(lower) && !results.some((r) => r.id === address)) results.push({ type: "address", id: address, label });
    }
  }
  return { query: q, results };
}

function labelsIndex(): Record<string, string> {
  return configuredLabels;
}

export function knownAddress(value: string | undefined): string | undefined {
  return normalizeAddress(value);
}

export function dbHandle() {
  return db();
}
