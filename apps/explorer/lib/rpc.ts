// Direct JSON-RPC reads for things the indexer has not seen yet (pending or very fresh items).
import { RPC_URL } from "./config";

export async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const response = await fetch(RPC_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const payload = (await response.json()) as { result?: T; error?: { message: string } };
  if (payload.error) throw new Error(payload.error.message);
  return payload.result as T;
}

export interface RpcTx {
  hash: string;
  blockNumber: string | null;
  blockHash: string | null;
  from: string;
  to: string | null;
  value: string;
  gas: string;
  gasPrice?: string;
  maxFeePerGas?: string;
  maxPriorityFeePerGas?: string;
  nonce: string;
  input: string;
  type?: string;
  transactionIndex: string | null;
  account?: string;
  factorySalt?: string;
  pqAlgorithm?: string;
  pqPublicKey?: string;
  policyVersion?: string;
  pqSignature?: string;
}

export interface RpcReceipt {
  status: string;
  gasUsed: string;
  effectiveGasPrice?: string;
  contractAddress: string | null;
  blockNumber: string;
  logs: Array<{ address: string; topics: string[]; data: string; logIndex: string }>;
}

export interface RpcBlock {
  number: string;
  hash: string;
  parentHash: string;
  miner: string;
  timestamp: string;
  gasUsed: string;
  gasLimit: string;
  baseFeePerGas?: string;
  difficulty: string;
  totalDifficulty?: string;
  size: string;
  nonce: string;
  extraData: string;
  transactions: string[];
}

export const hexToNumber = (hex: string | null | undefined) => (hex ? Number(BigInt(hex)) : 0);
export const hexToBigInt = (hex: string | null | undefined) => (hex ? BigInt(hex) : 0n);
