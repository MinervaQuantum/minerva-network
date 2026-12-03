// Typed client for the indexer API (network/docs/explorer/indexer-api.md).
import { INDEXER_URL } from "./config";

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
  total?: number;
}

export interface Status {
  ok: boolean;
  network: string;
  chainId: number;
  lastIndexedBlock: number;
  lastIndexedHash?: string;
  head: number;
  lag?: number;
  syncing: boolean;
  indexedBlockCount: number;
  transactionCount: number;
  eventCount: number;
  addressCount: number;
  reorgs: number;
  blocksPerSecond?: number;
  lastError?: string;
  updatedAt: string | null;
  verificationEnabled: boolean;
}

export interface Stats {
  network: { name: string; chainId: number; nativeCurrency: { name: string; symbol: string; decimals: number }; targetBlockTimeSeconds: number | null };
  head: { number: number; hash: string; timestamp: number } | null;
  sync: { lastIndexedBlock: number; chainHead: number; syncing: boolean; lag: number };
  totals: {
    blocks: number;
    transactions: number;
    pqTransactions: number;
    failedTransactions: number;
    addresses: number;
    contracts: number;
    pqAccounts: number;
    tokens: number;
    tokenTransfers: number;
    events: number;
    verifiedContracts: number;
    gasUsed: number;
    burnedWei: string;
    minerBaseFeeWei: string;
    baseFeeBurnBps: number;
  };
  recent: {
    sampleBlocks: number;
    avgBlockTimeSeconds: number | null;
    avgDifficulty: string | null;
    hashrateEstimate: string | null;
    avgGasUsed: number | null;
    blocksLast24h: number;
    transactionsLast24h: number;
    gasUsedLast24h: number;
    burnedLast24hWei: string;
  };
  generatedAt: string;
}

export interface DailyPoint {
  day: string;
  firstBlock: number;
  lastBlock: number;
  blocks: number;
  transactions: number;
  pqTransactions: number;
  failedTransactions: number;
  gasUsed: number;
  burnedWei: string;
  avgDifficulty: string | null;
  avgBlockTimeSeconds: number | null;
  tokenTransfers: number;
  newAddresses: number;
}

export interface Block {
  number: number;
  numberHex: string;
  hash: string;
  parentHash: string | null;
  timestamp: number;
  miner: string | null;
  minerLabel?: string;
  difficulty: string | null;
  totalDifficulty: string | null;
  gasLimit: number | null;
  gasUsed: number;
  baseFeePerGas: string | null;
  size: number | null;
  nonce: string | null;
  extraData: string | null;
  transactionCount: number;
  burnedWei: string;
  minerFeeWei: string;
  indexedAt?: string;
}

export interface PqSummary {
  account: string | null;
  factorySalt: string | null;
  algorithm: number | null;
  algorithmLabel?: string;
  policyVersion: number | null;
  publicKeyCommitment: string | null;
  publicKeyBytes: number | null;
  signatureBytes: number | null;
  publicKey?: string | null;
  signature?: string | null;
}

export interface Tx {
  hash: string;
  blockNumber: number;
  blockHash: string | null;
  transactionIndex: number;
  timestamp: number;
  from: string | null;
  fromLabel?: string;
  to: string | null;
  toLabel?: string;
  value: string;
  nonce: number | null;
  type: number;
  typeLabel: string;
  status?: string;
  success?: boolean;
  gasUsed: number | null;
  gasPrice: string | null;
  effectiveGasPrice: string | null;
  feeWei: string | null;
  contractAddress: string | null;
  method: string | null;
  selector: string | null;
  tags: string[];
  logCount: number;
  pq?: PqSummary;
  roles?: string[];
}

export interface Log {
  id: string;
  type: string;
  eventName: string | null;
  address: string;
  addressLabel?: string;
  blockNumber: number;
  transactionHash: string;
  transactionIndex: number;
  logIndex: number;
  timestamp: number;
  topics: string[];
  data: string;
  tags: string[];
  decoded?: Record<string, string>;
  args?: Record<string, unknown>;
}

export interface Token {
  address: string;
  standard: string;
  name: string | null;
  symbol: string | null;
  decimals: number | null;
  totalSupply: string | null;
  transferCount: number;
  holderCount: number;
  firstBlock: number;
  lastBlock: number;
  label?: string;
}

export interface Transfer {
  id: string;
  contract: string;
  standard: string;
  from: string;
  fromLabel?: string;
  to: string;
  toLabel?: string;
  value: string | null;
  tokenId: string | null;
  blockNumber: number;
  logIndex: number;
  transactionHash: string;
  timestamp: number;
  token?: Token;
}

export interface TxDetail extends Tx {
  input: string;
  gas: number | null;
  maxFeePerGas: string | null;
  maxPriorityFeePerGas: string | null;
  decoded?: { functionName: string; signature: string; args: Record<string, unknown> };
  logs: Log[];
  tokenTransfers: Transfer[];
  confirmations: number;
  indexedAt?: string;
}

export interface Verified {
  address: string;
  name: string;
  sourcePath: string;
  compilerVersion: string;
  evmVersion: string | null;
  optimizer: boolean;
  optimizerRuns: number | null;
  match: "full" | "partial" | string;
  abi: unknown[];
  constructorArgs: string | null;
  runtimeBytecodeHash: string;
  verifiedAt: string;
  sources?: Record<string, { content: string }>;
  settings?: Record<string, unknown>;
  standardJsonInput?: Record<string, unknown>;
}

export interface PqAccount {
  address: string;
  label?: string;
  pqPublicKeyCommitment: string | null;
  algorithm: number | null;
  algorithmLabel?: string;
  policyVersion: number | null;
  createdBlock: number | null;
  createdTx: string | null;
  factorySalt: string | null;
  pqTransactionCount: number;
  executePQCount: number;
  rotationCount: number;
  firstBlock: number;
  lastBlock: number;
}

export interface PqAccountDetail extends PqAccount {
  rotations: Log[];
  recentPqTransactions: Tx[];
}

export interface Live {
  balanceWei: string | null;
  hasCode: boolean | null;
  codeSize: number | null;
  nonce: number | null;
  accountControl: { exists: boolean; deployed: boolean; commitment: string; algorithm: number; policyVersion: number; controlRuleActive: boolean } | null;
}

export interface AddressSummary {
  address: string;
  label?: string;
  name: string | null;
  tags: string[];
  firstSeenBlock: number | null;
  lastSeenBlock: number | null;
  txCount: number;
  logCount: number;
  transferCount: number;
  minedBlocks: number;
  isContract: boolean;
  creator: string | null;
  creationTx: string | null;
  creationBlock: number | null;
  pqAccount: PqAccount | null;
  token: Token | null;
  verified: Verified | null;
}

export interface AddressActivity extends AddressSummary {
  transactions: Tx[];
  events: Log[];
  tokenBalances: TokenBalance[];
  live: Live;
  indexedAt: string | null;
}

export interface TokenBalance {
  contract: string;
  tokenId: string | null;
  balance: string;
  lastBlock: number;
  token: Token;
}

export interface Holder {
  holder: string;
  holderLabel?: string;
  tokenId: string | null;
  balance: string;
  lastBlock: number;
}

export interface ContractRow {
  address: string;
  label?: string;
  creator: string | null;
  creationTx: string | null;
  creationBlock: number | null;
  txCount: number;
  logCount: number;
  verified: { name: string; compilerVersion: string | null; match: string | null } | null;
  token: { standard: string; symbol: string | null } | null;
  tags: string[];
}

export interface ContractDetail extends AddressSummary {
  live: Live;
  verified: Verified | null;
}

export interface SearchResult {
  type: "block" | "transaction" | "address" | "contract" | "token" | "pq-account";
  id: string;
  label?: string;
  hash?: string;
  blockNumber?: number;
  pending?: boolean;
  known?: boolean;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly body?: unknown) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${INDEXER_URL}${path}`, { ...init, headers: { accept: "application/json", ...(init?.headers ?? {}) } });
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (!response.ok) {
    const message = body && typeof body === "object" && "error" in body ? String((body as { error: unknown }).error) : `HTTP ${response.status}`;
    throw new ApiError(message, response.status, body);
  }
  return body as T;
}

export const endpoints = {
  status: () => api<Status>("/status"),
  stats: () => api<Stats>("/stats"),
  daily: (days: number) => api<{ days: DailyPoint[] }>(`/stats/daily?days=${days}`),
  search: (q: string) => api<{ results: SearchResult[] }>(`/search?q=${encodeURIComponent(q)}`),
  blocks: (limit: number, cursor?: string | null) => api<Page<Block>>(`/blocks?limit=${limit}${cursor ? `&before=${cursor}` : ""}`),
  block: (id: string) => api<{ block: Block & { transactions: Tx[]; transactionHashes: string[] } }>(`/block/${encodeURIComponent(id)}`),
  txs: (limit: number, cursor?: string | null, type?: string) => api<Page<Tx>>(`/txs?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}${type ? `&type=${type}` : ""}`),
  tx: (hash: string) => api<{ transaction: TxDetail }>(`/tx/${hash}`),
  address: (address: string) => api<AddressActivity>(`/address/${address}`),
  addressTxs: (address: string, limit: number, cursor?: string | null) => api<Page<Tx>>(`/address/${address}/txs?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`),
  addressLogs: (address: string, limit: number, cursor?: string | null) => api<Page<Log>>(`/address/${address}/logs?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`),
  addressTransfers: (address: string, limit: number, cursor?: string | null) => api<Page<Transfer>>(`/address/${address}/transfers?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`),
  addressTokens: (address: string) => api<{ items: TokenBalance[] }>(`/address/${address}/tokens`),
  live: (address: string) => api<Live>(`/address/${address}/live`),
  tokens: (limit: number, cursor?: string | null, standard?: string) => api<Page<Token>>(`/tokens?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}${standard ? `&standard=${standard}` : ""}`),
  token: (address: string) => api<{ token: Token & { verified: Verified | null } }>(`/token/${address}`),
  holders: (address: string, limit: number, cursor?: string | null) => api<Page<Holder>>(`/token/${address}/holders?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`),
  tokenTransfers: (address: string, limit: number, cursor?: string | null) => api<Page<Transfer>>(`/token/${address}/transfers?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`),
  accounts: (limit: number, cursor?: string | null) => api<Page<PqAccount>>(`/accounts?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`),
  account: (address: string) => api<{ account: PqAccountDetail }>(`/accounts/${address}`),
  contracts: (limit: number, cursor?: string | null) => api<Page<ContractRow>>(`/contracts?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}`),
  contract: (address: string) => api<{ contract: ContractDetail }>(`/contracts/${address}`),
  compilers: () => api<{ latestRelease: string; releases: Record<string, string> }>("/contracts/compilers"),
  verify: (address: string, body: unknown) => api<{ verified: Verified }>(`/contracts/${address}/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  events: (limit: number, cursor?: string | null, type?: string) => api<Page<Log>>(`/events?limit=${limit}${cursor ? `&cursor=${cursor}` : ""}${type ? `&type=${encodeURIComponent(type)}` : ""}`),
  proofs: (kind: string) => api<Record<string, unknown>>(`/proofs/${kind}`),
  proof: (kind: string, subject: string) => api<Record<string, unknown>>(`/proofs/${kind}/${subject}`),
};

export function proofBundleUrl(kind: string, subject: string) {
  return `${INDEXER_URL}/proofs/${kind}/${subject}?bundle=1`;
}
