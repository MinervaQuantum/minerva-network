import { config } from "./config.js";

export interface RpcTransaction {
  hash: string;
  blockHash?: string | null;
  blockNumber?: string | null;
  transactionIndex?: string | null;
  from?: string;
  to?: string | null;
  value?: string;
  nonce?: string;
  input?: string;
  gas?: string;
  gasPrice?: string;
  maxFeePerGas?: string;
  maxPriorityFeePerGas?: string;
  type?: string;
  chainId?: string;
  // MinervaPQTxV1
  account?: string;
  factorySalt?: string;
  pqAlgorithm?: string;
  pqPublicKey?: string;
  policyVersion?: string;
  pqSignature?: string;
}

export interface RpcLog {
  address: string;
  topics: string[];
  data: string;
  blockNumber?: string;
  transactionHash?: string;
  transactionIndex?: string;
  blockHash?: string;
  logIndex?: string;
  removed?: boolean;
}

export interface RpcReceipt {
  transactionHash: string;
  transactionIndex?: string;
  blockHash?: string;
  blockNumber?: string;
  from?: string;
  to?: string | null;
  contractAddress?: string | null;
  status?: string;
  gasUsed?: string;
  cumulativeGasUsed?: string;
  effectiveGasPrice?: string;
  logs?: RpcLog[];
}

export interface RpcBlock {
  number: string;
  hash: string;
  parentHash?: string;
  timestamp?: string;
  miner?: string;
  difficulty?: string;
  totalDifficulty?: string;
  gasLimit?: string;
  gasUsed?: string;
  baseFeePerGas?: string;
  size?: string;
  nonce?: string;
  extraData?: string;
  transactions: Array<RpcTransaction | string>;
}

interface RpcEnvelope<T> {
  id: number;
  result?: T;
  error?: { code?: number; message: string };
}

export class RpcError extends Error {
  constructor(message: string, readonly code?: number) {
    super(message);
  }
}

async function post(body: unknown, timeoutMs = 30_000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(config.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) throw new RpcError(`rpc http ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const payload = (await post({ jsonrpc: "2.0", id: 1, method, params })) as RpcEnvelope<T>;
  if (payload.error) throw new RpcError(payload.error.message, payload.error.code);
  return payload.result as T;
}

/** Batched JSON-RPC; results are returned in request order. Per-request errors become `undefined`. */
export async function rpcBatch<T>(calls: Array<{ method: string; params?: unknown[] }>): Promise<Array<T | undefined>> {
  if (calls.length === 0) return [];
  const body = calls.map((call, index) => ({ jsonrpc: "2.0", id: index, method: call.method, params: call.params ?? [] }));
  const payload = (await post(body, 60_000)) as RpcEnvelope<T>[] | RpcEnvelope<T>;
  if (!Array.isArray(payload)) {
    if (payload.error) throw new RpcError(payload.error.message, payload.error.code);
    throw new RpcError("batch response was not an array");
  }
  const results: Array<T | undefined> = new Array(calls.length).fill(undefined);
  for (const item of payload) {
    if (typeof item.id === "number" && item.id >= 0 && item.id < calls.length && !item.error) results[item.id] = item.result;
  }
  return results;
}

export function hexToNumber(value: string | null | undefined): number | undefined {
  if (!value || !/^0x[0-9a-fA-F]+$/.test(value)) return undefined;
  return Number(BigInt(value));
}

export function hexToBigInt(value: string | null | undefined): bigint {
  if (!value || !/^0x[0-9a-fA-F]+$/.test(value)) return 0n;
  return BigInt(value);
}

export function toHexQuantity(value: number | bigint): string {
  return `0x${value.toString(16)}`;
}
