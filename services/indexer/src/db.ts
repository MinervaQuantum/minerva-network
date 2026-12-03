import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { config } from "./config.js";

export const SCHEMA_VERSION = 3;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS blocks (
  number INTEGER PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,
  parent_hash TEXT,
  timestamp INTEGER NOT NULL,
  miner TEXT,
  difficulty TEXT,
  total_difficulty TEXT,
  gas_limit INTEGER,
  gas_used INTEGER NOT NULL DEFAULT 0,
  base_fee TEXT,
  size INTEGER,
  nonce TEXT,
  extra_data TEXT,
  tx_count INTEGER NOT NULL DEFAULT 0,
  burned_wei TEXT NOT NULL DEFAULT '0',
  miner_fee_wei TEXT NOT NULL DEFAULT '0',
  indexed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS blocks_miner ON blocks(miner, number DESC);
CREATE INDEX IF NOT EXISTS blocks_timestamp ON blocks(timestamp);

CREATE TABLE IF NOT EXISTS transactions (
  hash TEXT PRIMARY KEY,
  block_number INTEGER NOT NULL,
  block_hash TEXT,
  tx_index INTEGER NOT NULL DEFAULT 0,
  timestamp INTEGER NOT NULL,
  from_addr TEXT,
  to_addr TEXT,
  value TEXT NOT NULL DEFAULT '0',
  nonce INTEGER,
  input TEXT,
  selector TEXT,
  method TEXT,
  gas INTEGER,
  gas_price TEXT,
  max_fee TEXT,
  max_priority_fee TEXT,
  type INTEGER NOT NULL DEFAULT 0,
  status INTEGER,
  gas_used INTEGER,
  effective_gas_price TEXT,
  fee_wei TEXT,
  contract_address TEXT,
  pq_account TEXT,
  pq_factory_salt TEXT,
  pq_algorithm INTEGER,
  pq_policy_version INTEGER,
  pq_public_key_commitment TEXT,
  pq_public_key_bytes INTEGER,
  pq_signature_bytes INTEGER,
  decoded TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  log_count INTEGER NOT NULL DEFAULT 0,
  indexed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS transactions_block ON transactions(block_number DESC, tx_index DESC);
CREATE INDEX IF NOT EXISTS transactions_type ON transactions(type, block_number DESC, tx_index DESC);
CREATE INDEX IF NOT EXISTS transactions_contract ON transactions(contract_address) WHERE contract_address IS NOT NULL;

CREATE TABLE IF NOT EXISTS pq_payloads (
  hash TEXT PRIMARY KEY,
  public_key TEXT,
  signature TEXT
);

CREATE TABLE IF NOT EXISTS logs (
  id TEXT PRIMARY KEY,
  block_number INTEGER NOT NULL,
  tx_hash TEXT NOT NULL,
  tx_index INTEGER NOT NULL DEFAULT 0,
  log_index INTEGER NOT NULL,
  timestamp INTEGER NOT NULL,
  address TEXT NOT NULL,
  topic0 TEXT,
  topic1 TEXT,
  topic2 TEXT,
  topic3 TEXT,
  data TEXT,
  type TEXT NOT NULL,
  event_name TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  decoded TEXT,
  args TEXT
);
CREATE INDEX IF NOT EXISTS logs_block ON logs(block_number DESC, log_index DESC);
CREATE INDEX IF NOT EXISTS logs_type ON logs(type, block_number DESC, log_index DESC);
CREATE INDEX IF NOT EXISTS logs_address ON logs(address, block_number DESC, log_index DESC);
CREATE INDEX IF NOT EXISTS logs_tx ON logs(tx_hash, log_index);

CREATE TABLE IF NOT EXISTS address_txs (
  address TEXT NOT NULL,
  block_number INTEGER NOT NULL,
  tx_index INTEGER NOT NULL,
  tx_hash TEXT NOT NULL,
  roles TEXT NOT NULL,
  PRIMARY KEY (address, tx_hash)
);
CREATE INDEX IF NOT EXISTS address_txs_order ON address_txs(address, block_number DESC, tx_index DESC);

CREATE TABLE IF NOT EXISTS address_logs (
  address TEXT NOT NULL,
  block_number INTEGER NOT NULL,
  log_index INTEGER NOT NULL,
  log_id TEXT NOT NULL,
  PRIMARY KEY (address, log_id)
);
CREATE INDEX IF NOT EXISTS address_logs_order ON address_logs(address, block_number DESC, log_index DESC);

CREATE TABLE IF NOT EXISTS addresses (
  address TEXT PRIMARY KEY,
  first_seen_block INTEGER NOT NULL,
  last_seen_block INTEGER NOT NULL,
  tx_count INTEGER NOT NULL DEFAULT 0,
  log_count INTEGER NOT NULL DEFAULT 0,
  transfer_count INTEGER NOT NULL DEFAULT 0,
  is_contract INTEGER NOT NULL DEFAULT 0,
  creator TEXT,
  creation_tx TEXT,
  creation_block INTEGER,
  name TEXT,
  tags TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS addresses_contracts ON addresses(is_contract, creation_block DESC) WHERE is_contract = 1;
CREATE INDEX IF NOT EXISTS addresses_activity ON addresses(last_seen_block DESC);

CREATE TABLE IF NOT EXISTS tokens (
  address TEXT PRIMARY KEY,
  standard TEXT NOT NULL,
  name TEXT,
  symbol TEXT,
  decimals INTEGER,
  total_supply TEXT,
  transfer_count INTEGER NOT NULL DEFAULT 0,
  holder_count INTEGER NOT NULL DEFAULT 0,
  first_block INTEGER NOT NULL,
  last_block INTEGER NOT NULL,
  metadata_fetched_at TEXT
);
CREATE INDEX IF NOT EXISTS tokens_activity ON tokens(standard, transfer_count DESC);

CREATE TABLE IF NOT EXISTS token_transfers (
  id TEXT PRIMARY KEY,
  contract TEXT NOT NULL,
  standard TEXT NOT NULL,
  from_addr TEXT NOT NULL,
  to_addr TEXT NOT NULL,
  value TEXT,
  token_id TEXT,
  block_number INTEGER NOT NULL,
  log_index INTEGER NOT NULL,
  tx_hash TEXT NOT NULL,
  timestamp INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS token_transfers_contract ON token_transfers(contract, block_number DESC, log_index DESC);
CREATE INDEX IF NOT EXISTS token_transfers_from ON token_transfers(from_addr, block_number DESC, log_index DESC);
CREATE INDEX IF NOT EXISTS token_transfers_to ON token_transfers(to_addr, block_number DESC, log_index DESC);
CREATE INDEX IF NOT EXISTS token_transfers_order ON token_transfers(block_number DESC, log_index DESC);

CREATE TABLE IF NOT EXISTS token_balances (
  contract TEXT NOT NULL,
  holder TEXT NOT NULL,
  token_id TEXT NOT NULL DEFAULT '',
  balance TEXT NOT NULL DEFAULT '0',
  last_block INTEGER NOT NULL,
  PRIMARY KEY (contract, holder, token_id)
);
CREATE INDEX IF NOT EXISTS token_balances_holder ON token_balances(holder, contract);

CREATE TABLE IF NOT EXISTS pq_accounts (
  address TEXT PRIMARY KEY,
  commitment TEXT,
  algorithm INTEGER,
  policy_version INTEGER,
  created_block INTEGER,
  created_tx TEXT,
  factory_salt TEXT,
  pq_tx_count INTEGER NOT NULL DEFAULT 0,
  execute_count INTEGER NOT NULL DEFAULT 0,
  rotation_count INTEGER NOT NULL DEFAULT 0,
  first_block INTEGER NOT NULL,
  last_block INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pq_accounts_activity ON pq_accounts(last_block DESC);

CREATE TABLE IF NOT EXISTS daily_stats (
  day TEXT PRIMARY KEY,
  first_block INTEGER NOT NULL,
  last_block INTEGER NOT NULL,
  blocks INTEGER NOT NULL DEFAULT 0,
  txs INTEGER NOT NULL DEFAULT 0,
  pq_txs INTEGER NOT NULL DEFAULT 0,
  failed_txs INTEGER NOT NULL DEFAULT 0,
  gas_used INTEGER NOT NULL DEFAULT 0,
  burned_wei TEXT NOT NULL DEFAULT '0',
  new_addresses INTEGER NOT NULL DEFAULT 0,
  token_transfers INTEGER NOT NULL DEFAULT 0,
  difficulty_sum TEXT NOT NULL DEFAULT '0',
  first_timestamp INTEGER NOT NULL,
  last_timestamp INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS verified_contracts (
  address TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_path TEXT NOT NULL,
  compiler_version TEXT NOT NULL,
  evm_version TEXT,
  optimizer INTEGER NOT NULL DEFAULT 0,
  optimizer_runs INTEGER,
  match TEXT NOT NULL,
  abi TEXT NOT NULL,
  sources TEXT NOT NULL,
  settings TEXT NOT NULL,
  standard_json TEXT NOT NULL,
  constructor_args TEXT,
  runtime_bytecode_hash TEXT NOT NULL,
  verified_at TEXT NOT NULL
);
`;

export type Db = DatabaseSync;

let database: DatabaseSync | undefined;
const statements = new Map<string, Stmt>();

/** Loosely typed statement wrapper: callers cast rows to their row interfaces. */
export interface Stmt {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get(...args: unknown[]): any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  all(...args: unknown[]): any[];
  run(...args: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}

function wrap(prepared: StatementSync): Stmt {
  const params = (args: unknown[]) => args.map((a) => (a === undefined ? null : a)) as SQLInputValue[];
  return {
    get: (...args) => prepared.get(...params(args)),
    all: (...args) => prepared.all(...params(args)),
    run: (...args) => prepared.run(...params(args)),
  };
}

export function openDatabase(file: string = config.dbFile, options: { reset?: boolean } = {}): DatabaseSync {
  if (file !== ":memory:") mkdirSync(config.dataDir, { recursive: true });
  if (options.reset && file !== ":memory:" && existsSync(file)) {
    for (const suffix of ["", "-wal", "-shm"]) rmSync(`${file}${suffix}`, { force: true });
  }
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA synchronous = NORMAL");
  db.exec("PRAGMA temp_store = MEMORY");
  db.exec("PRAGMA cache_size = -65536");
  db.exec(SCHEMA);

  const chainId = metaGet(db, "chainId");
  const schemaVersion = metaGet(db, "schemaVersion");
  const mismatch =
    (chainId !== undefined && Number(chainId) !== config.chainId) ||
    (schemaVersion !== undefined && Number(schemaVersion) !== SCHEMA_VERSION) ||
    process.env.MINERVA_INDEXER_RESET === "1";
  if (mismatch && file !== ":memory:") {
    db.close();
    for (const suffix of ["", "-wal", "-shm"]) rmSync(`${file}${suffix}`, { force: true });
    return openDatabase(file, { reset: false });
  }
  if (chainId === undefined) {
    metaSet(db, "chainId", String(config.chainId));
    metaSet(db, "schemaVersion", String(SCHEMA_VERSION));
    metaSet(db, "createdAt", new Date().toISOString());
  }
  database = db;
  statements.clear();
  return db;
}

export function db(): DatabaseSync {
  if (!database) throw new Error("database not opened");
  return database;
}

/** Cached prepared statement. */
export function stmt(sql: string): Stmt {
  let prepared = statements.get(sql);
  if (!prepared) {
    prepared = wrap(db().prepare(sql));
    statements.set(sql, prepared);
  }
  return prepared;
}

export function metaGet(target: DatabaseSync, key: string): string | undefined {
  const row = target.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value;
}

export function metaSet(target: DatabaseSync, key: string, value: string) {
  target.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

export function getMeta(key: string): string | undefined {
  return metaGet(db(), key);
}

export function setMeta(key: string, value: string) {
  metaSet(db(), key, value);
}

export function transaction<T>(fn: () => T): T {
  const target = db();
  target.exec("BEGIN");
  try {
    const result = fn();
    target.exec("COMMIT");
    return result;
  } catch (error) {
    target.exec("ROLLBACK");
    throw error;
  }
}

/** Removes every row at or above `fromBlock` (reorg rollback). Aggregates are rebuilt by the caller. */
export function deleteFromBlock(fromBlock: number) {
  const target = db();
  target.prepare("DELETE FROM address_logs WHERE block_number >= ?").run(fromBlock);
  target.prepare("DELETE FROM address_txs WHERE block_number >= ?").run(fromBlock);
  target.prepare("DELETE FROM token_transfers WHERE block_number >= ?").run(fromBlock);
  target.prepare("DELETE FROM logs WHERE block_number >= ?").run(fromBlock);
  target.prepare("DELETE FROM pq_payloads WHERE hash IN (SELECT hash FROM transactions WHERE block_number >= ?)").run(fromBlock);
  target.prepare("DELETE FROM transactions WHERE block_number >= ?").run(fromBlock);
  target.prepare("DELETE FROM blocks WHERE number >= ?").run(fromBlock);
  target.prepare("DELETE FROM daily_stats WHERE first_block >= ?").run(fromBlock);
}
