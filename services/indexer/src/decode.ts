import {
  decodeEventLog,
  decodeFunctionData,
  keccak256,
  toEventSelector,
  toFunctionSelector,
  type Abi,
  type AbiEvent,
  type AbiFunction,
  type Hex,
} from "viem";
import { KNOWN_ABI } from "./abis.generated.js";
import type { RpcLog, RpcReceipt, RpcTransaction } from "./rpc.js";
import { hexToBigInt, hexToNumber } from "./rpc.js";
import { MINERVA_PQ_TX_TYPE, config } from "./config.js";

/** Token and common fragments that are not part of the Minerva Foundry projects. */
const STANDARD_ABI = [
  { type: "event", name: "Transfer", inputs: [{ name: "from", type: "address", indexed: true }, { name: "to", type: "address", indexed: true }, { name: "value", type: "uint256" }] },
  { type: "event", name: "Transfer", inputs: [{ name: "from", type: "address", indexed: true }, { name: "to", type: "address", indexed: true }, { name: "tokenId", type: "uint256", indexed: true }] },
  { type: "event", name: "Approval", inputs: [{ name: "owner", type: "address", indexed: true }, { name: "spender", type: "address", indexed: true }, { name: "value", type: "uint256" }] },
  { type: "event", name: "Approval", inputs: [{ name: "owner", type: "address", indexed: true }, { name: "approved", type: "address", indexed: true }, { name: "tokenId", type: "uint256", indexed: true }] },
  { type: "event", name: "ApprovalForAll", inputs: [{ name: "owner", type: "address", indexed: true }, { name: "operator", type: "address", indexed: true }, { name: "approved", type: "bool" }] },
  { type: "event", name: "TransferSingle", inputs: [{ name: "operator", type: "address", indexed: true }, { name: "from", type: "address", indexed: true }, { name: "to", type: "address", indexed: true }, { name: "id", type: "uint256" }, { name: "value", type: "uint256" }] },
  { type: "event", name: "TransferBatch", inputs: [{ name: "operator", type: "address", indexed: true }, { name: "from", type: "address", indexed: true }, { name: "to", type: "address", indexed: true }, { name: "ids", type: "uint256[]" }, { name: "values", type: "uint256[]" }] },
  { type: "event", name: "URI", inputs: [{ name: "value", type: "string" }, { name: "id", type: "uint256", indexed: true }] },
  { type: "event", name: "OwnershipTransferred", inputs: [{ name: "previousOwner", type: "address", indexed: true }, { name: "newOwner", type: "address", indexed: true }] },
  { type: "event", name: "RoleGranted", inputs: [{ name: "role", type: "bytes32", indexed: true }, { name: "account", type: "address", indexed: true }, { name: "sender", type: "address", indexed: true }] },
  { type: "event", name: "RoleRevoked", inputs: [{ name: "role", type: "bytes32", indexed: true }, { name: "account", type: "address", indexed: true }, { name: "sender", type: "address", indexed: true }] },
  { type: "event", name: "Paused", inputs: [{ name: "account", type: "address" }] },
  { type: "event", name: "Unpaused", inputs: [{ name: "account", type: "address" }] },
  { type: "function", name: "transfer", stateMutability: "nonpayable", inputs: [{ name: "to", type: "address" }, { name: "value", type: "uint256" }], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "transferFrom", stateMutability: "nonpayable", inputs: [{ name: "from", type: "address" }, { name: "to", type: "address" }, { name: "value", type: "uint256" }], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "spender", type: "address" }, { name: "value", type: "uint256" }], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "safeTransferFrom", stateMutability: "nonpayable", inputs: [{ name: "from", type: "address" }, { name: "to", type: "address" }, { name: "tokenId", type: "uint256" }], outputs: [] },
  { type: "function", name: "safeTransferFrom", stateMutability: "nonpayable", inputs: [{ name: "from", type: "address" }, { name: "to", type: "address" }, { name: "tokenId", type: "uint256" }, { name: "data", type: "bytes" }], outputs: [] },
  { type: "function", name: "safeTransferFrom", stateMutability: "nonpayable", inputs: [{ name: "from", type: "address" }, { name: "to", type: "address" }, { name: "id", type: "uint256" }, { name: "value", type: "uint256" }, { name: "data", type: "bytes" }], outputs: [] },
  { type: "function", name: "setApprovalForAll", stateMutability: "nonpayable", inputs: [{ name: "operator", type: "address" }, { name: "approved", type: "bool" }], outputs: [] },
  { type: "function", name: "mint", stateMutability: "nonpayable", inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }], outputs: [] },
  { type: "function", name: "burn", stateMutability: "nonpayable", inputs: [{ name: "amount", type: "uint256" }], outputs: [] },
  { type: "function", name: "name", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "string" }] },
  { type: "function", name: "symbol", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "string" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint8" }] },
  { type: "function", name: "totalSupply", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "owner", type: "address" }], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "supportsInterface", stateMutability: "view", inputs: [{ name: "interfaceId", type: "bytes4" }], outputs: [{ name: "", type: "bool" }] },
] as const satisfies Abi;

export const ERC_METADATA_ABI = STANDARD_ABI.filter((f) => f.type === "function") as unknown as Abi;

const ALL_ABI: Abi = [...(KNOWN_ABI as unknown as Abi), ...(STANDARD_ABI as unknown as Abi)];

const eventsByTopic = new Map<string, AbiEvent[]>();
const functionsBySelector = new Map<string, AbiFunction[]>();
for (const item of ALL_ABI) {
  if (item.type === "event") {
    const topic = toEventSelector(item).toLowerCase();
    const list = eventsByTopic.get(topic) ?? [];
    if (!list.some((known) => JSON.stringify(known.inputs) === JSON.stringify(item.inputs))) list.push(item);
    eventsByTopic.set(topic, list);
  } else if (item.type === "function") {
    const selector = toFunctionSelector(item).toLowerCase();
    const list = functionsBySelector.get(selector) ?? [];
    if (!list.some((known) => JSON.stringify(known.inputs) === JSON.stringify(item.inputs))) list.push(item);
    functionsBySelector.set(selector, list);
  }
}

export function knownFunctionNames(): Record<string, string> {
  return Object.fromEntries([...functionsBySelector.entries()].map(([selector, fns]) => [selector, fns[0]!.name]));
}

/** Converts bigint / nested values into JSON-friendly strings. */
export function jsonable(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(jsonable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, jsonable(v)]));
  }
  return value;
}

/** Decodes calldata against every known fragment. */
export function decodeCalldata(input: string | undefined): { functionName: string; signature: string; args: Record<string, unknown> } | undefined {
  if (!input || input.length < 10) return undefined;
  const selector = input.slice(0, 10).toLowerCase();
  const candidates = functionsBySelector.get(selector);
  if (!candidates) return undefined;
  for (const fn of candidates) {
    try {
      const decoded = decodeFunctionData({ abi: [fn], data: input as Hex });
      const names = fn.inputs.map((i, index) => i.name || `arg${index}`);
      const args = Object.fromEntries(((decoded.args ?? []) as unknown[]).map((value, index) => [names[index]!, jsonable(value)]));
      return { functionName: fn.name, signature: `${fn.name}(${fn.inputs.map((i) => i.type).join(",")})`, args };
    } catch {
      // try the next overload
    }
  }
  return undefined;
}

export function decodeEvent(log: Pick<RpcLog, "topics" | "data">): { eventName: string; signature: string; args: Record<string, unknown> } | undefined {
  const topic0 = log.topics[0]?.toLowerCase();
  if (!topic0) return undefined;
  const candidates = eventsByTopic.get(topic0);
  if (!candidates) return undefined;
  for (const event of candidates) {
    try {
      const decoded = decodeEventLog({ abi: [event], data: log.data as Hex, topics: log.topics as [Hex, ...Hex[]] });
      const args = decoded.args as Record<string, unknown> | readonly unknown[] | undefined;
      const named = Array.isArray(args)
        ? Object.fromEntries(args.map((v, i) => [event.inputs[i]?.name || `arg${i}`, jsonable(v)]))
        : (jsonable(args ?? {}) as Record<string, unknown>);
      return { eventName: event.name, signature: `${event.name}(${event.inputs.map((i) => i.type).join(",")})`, args: named };
    } catch {
      // try the next candidate with the same topic
    }
  }
  return undefined;
}

// ----- Minerva system events and calls (kept byte-compatible with indexer v1 and the proof verifier) -----

const functionSelectors: Record<string, string[]> = {
  "0xf8a59370": ["account-factory-call", "minerva-account-create"],
  "0xaffdafad": ["pq-execute-call", "pq-authorized"],
  "0x198bb723": ["pq-key-rotation-call", "pq-authorized"],
  "0x5389bfe5": ["admin-treasury-transfer-call", "pq-admin"],
  "0x635e2e5d": ["admin-policy-call", "pq-admin"],
};

export const eventTopics: Record<string, { type: string; tags: string[] }> = {
  "0x934abbffb6906db60a85b076f1e41da9667dfa53c7724f4fe2333298d7b1db8c": { type: "AccountCreated", tags: ["minerva-account-created", "pq-native"] },
  "0x191b0fcd7394ababe50b44fd8160c07e20f21ff5ca2955a00d771a2f5c2cd5bf": { type: "ExecutedPQ", tags: ["pq-execute", "pq-authorized"] },
  "0x014bfaa875b999063943994efbfefb77a52027329c6ea80da9439fd4f6790221": { type: "PQKeyRotated", tags: ["pq-key-rotation", "pq-authorized"] },
  "0x5d287c3dbdf588d1732266ef7326b39714c9ba6e9a0deff4adf5df6798ed41be": { type: "TreasuryTransferred", tags: ["pq-admin", "treasury-transfer"] },
  "0x648773e3481db1ba1bae6fd6b463587a1e1d7add09423854b62d81c91848be54": { type: "PolicyRecorded", tags: ["pq-admin", "policy-recorded"] },
  "0xf6f3bf9d00b52384d77c0b88440f0c216676d7ff221073342ec0606c43ccc40c": { type: "TreasuryReceived", tags: ["treasury-received"] },
};

const TOKEN_TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const ERC1155_TRANSFER_SINGLE_TOPIC = "0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62";
const ERC1155_TRANSFER_BATCH_TOPIC = "0x4a39dc06d4c0dbc64b70af90fd698a233a518aa5d07e595d983b8c0526c8f7fb";

export function normalizeAddress(value: string | null | undefined): string | undefined {
  return value?.match(/^0x[a-fA-F0-9]{40}$/) ? value.toLowerCase() : undefined;
}

export function unique<T>(values: T[]): T[] {
  return [...new Set(values.filter(Boolean))];
}

function decodeIndexedAddress(topic: string | undefined) {
  if (!topic || !/^0x[a-fA-F0-9]{64}$/.test(topic)) return undefined;
  return `0x${topic.slice(-40)}`.toLowerCase();
}

function decodeWord(data: string | undefined, index: number) {
  if (!data || !data.startsWith("0x")) return undefined;
  const start = 2 + index * 64;
  const word = data.slice(start, start + 64);
  return word.length === 64 ? `0x${word}` : undefined;
}

function decodeUint(data: string | undefined, index: number) {
  const word = decodeWord(data, index);
  return word ? BigInt(word).toString() : undefined;
}

export type TokenStandard = "erc20" | "erc721" | "erc1155";

export interface TokenMovement {
  standard: TokenStandard;
  from: string;
  to: string;
  value?: string;
  tokenId?: string;
}

export interface ClassifiedLog {
  id: string;
  type: string;
  eventName?: string;
  signature?: string;
  address: string;
  blockNumber: number;
  transactionHash: string;
  transactionIndex: number;
  logIndex: number;
  topics: string[];
  data: string;
  tags: string[];
  decoded?: Record<string, string>;
  args?: Record<string, unknown>;
  /** Token movements (several for ERC-1155 batches). */
  movements: TokenMovement[];
  participants: string[];
}

function classifyTokenLog(log: RpcLog, decoded: Record<string, string>, movements: TokenMovement[]): { type: string; tags: string[] } | undefined {
  const topic0 = log.topics[0]?.toLowerCase();
  if (topic0 === TOKEN_TRANSFER_TOPIC && log.topics.length === 3) {
    const from = decodeIndexedAddress(log.topics[1]);
    const to = decodeIndexedAddress(log.topics[2]);
    if (from) decoded.from = from;
    if (to) decoded.to = to;
    const value = decodeUint(log.data, 0);
    if (value) decoded.value = value;
    if (from && to) movements.push({ standard: "erc20", from, to, value: value ?? "0" });
    return { type: "Erc20Transfer", tags: ["erc20-transfer", "token-transfer"] };
  }
  if (topic0 === TOKEN_TRANSFER_TOPIC && log.topics.length === 4) {
    const from = decodeIndexedAddress(log.topics[1]);
    const to = decodeIndexedAddress(log.topics[2]);
    if (from) decoded.from = from;
    if (to) decoded.to = to;
    const tokenId = log.topics[3] ? BigInt(log.topics[3]).toString() : undefined;
    if (tokenId) decoded.tokenId = tokenId;
    if (from && to) movements.push({ standard: "erc721", from, to, tokenId, value: "1" });
    return { type: "Erc721Transfer", tags: ["erc721-transfer", "nft-transfer"] };
  }
  if (topic0 === ERC1155_TRANSFER_SINGLE_TOPIC && log.topics.length === 4) {
    const operator = decodeIndexedAddress(log.topics[1]);
    const from = decodeIndexedAddress(log.topics[2]);
    const to = decodeIndexedAddress(log.topics[3]);
    if (operator) decoded.operator = operator;
    if (from) decoded.from = from;
    if (to) decoded.to = to;
    const tokenId = decodeUint(log.data, 0);
    const value = decodeUint(log.data, 1);
    if (tokenId) decoded.tokenId = tokenId;
    if (value) decoded.value = value;
    if (from && to) movements.push({ standard: "erc1155", from, to, tokenId, value: value ?? "0" });
    return { type: "Erc1155TransferSingle", tags: ["erc1155-transfer", "nft-transfer"] };
  }
  if (topic0 === ERC1155_TRANSFER_BATCH_TOPIC && log.topics.length === 4) {
    const operator = decodeIndexedAddress(log.topics[1]);
    const from = decodeIndexedAddress(log.topics[2]);
    const to = decodeIndexedAddress(log.topics[3]);
    if (operator) decoded.operator = operator;
    if (from) decoded.from = from;
    if (to) decoded.to = to;
    const generic = decodeEvent(log);
    const ids = (generic?.args.ids as string[] | undefined) ?? [];
    const values = (generic?.args.values as string[] | undefined) ?? [];
    if (from && to) ids.forEach((id, index) => movements.push({ standard: "erc1155", from, to, tokenId: id, value: values[index] ?? "0" }));
    return { type: "Erc1155TransferBatch", tags: ["erc1155-transfer", "nft-transfer"] };
  }
  return undefined;
}

export function classifyLog(log: RpcLog, blockNumber: number, transactionHash: string, transactionIndex: number): ClassifiedLog {
  const topic0 = log.topics[0]?.toLowerCase();
  const known = topic0 ? eventTopics[topic0] : undefined;
  const logIndex = hexToNumber(log.logIndex) ?? 0;
  const decoded: Record<string, string> = {};
  const movements: TokenMovement[] = [];
  const token = known ? undefined : classifyTokenLog(log, decoded, movements);
  const type = known?.type ?? token?.type ?? "ContractLog";

  if (type === "AccountCreated") {
    const account = decodeIndexedAddress(log.topics[1]);
    if (account) decoded.account = account;
    if (log.topics[2]) decoded.pqPublicKeyCommitment = log.topics[2];
    const salt = decodeWord(log.data, 0);
    if (salt) decoded.salt = salt;
  }
  if (type === "ExecutedPQ") {
    const target = decodeIndexedAddress(log.topics[1]);
    if (target) decoded.target = target;
    const value = decodeUint(log.data, 0);
    const nonce = decodeUint(log.data, 2);
    if (value) decoded.value = value;
    if (nonce) decoded.nonce = nonce;
  }
  if (type === "PQKeyRotated") {
    if (log.topics[1]) decoded.previousPublicKeyCommitment = log.topics[1];
    if (log.topics[2]) decoded.newPublicKeyCommitment = log.topics[2];
    const nonce = decodeUint(log.data, 0);
    if (nonce) decoded.nonce = nonce;
  }
  if (type === "TreasuryTransferred") {
    const controller = decodeIndexedAddress(log.topics[1]);
    const target = decodeIndexedAddress(log.topics[2]);
    if (controller) decoded.controller = controller;
    if (target) decoded.target = target;
    const value = decodeUint(log.data, 0);
    if (value) decoded.value = value;
  }
  if (type === "PolicyRecorded") {
    const controller = decodeIndexedAddress(log.topics[1]);
    if (controller) decoded.controller = controller;
    if (log.topics[2]) decoded.key = log.topics[2];
    const value = decodeWord(log.data, 0);
    const nonce = decodeUint(log.data, 1);
    if (value) decoded.value = value;
    if (nonce) decoded.nonce = nonce;
  }
  if (type === "TreasuryReceived") {
    const sender = decodeIndexedAddress(log.topics[1]);
    if (sender) decoded.sender = sender;
    const value = decodeUint(log.data, 0);
    if (value) decoded.value = value;
  }

  const generic = decodeEvent(log);
  const participants = unique([
    log.address.toLowerCase(),
    ...Object.values(decoded).map((v) => normalizeAddress(v)).filter((v): v is string => Boolean(v)),
    ...Object.values(generic?.args ?? {}).map((v) => (typeof v === "string" ? normalizeAddress(v) : undefined)).filter((v): v is string => Boolean(v)),
  ]);

  return {
    id: `${transactionHash}:${logIndex}`,
    type,
    eventName: generic?.eventName ?? (type !== "ContractLog" ? type : undefined),
    signature: generic?.signature,
    address: log.address.toLowerCase(),
    blockNumber,
    transactionHash,
    transactionIndex,
    logIndex,
    topics: log.topics,
    data: log.data,
    tags: unique([
      ...(known?.tags ?? []),
      ...(token?.tags ?? []),
      type === "ContractLog" ? "contract-log" : token ? "token-event" : "minerva-event",
      ...(generic && type === "ContractLog" ? ["decoded"] : []),
    ]),
    decoded: Object.keys(decoded).length > 0 ? decoded : undefined,
    args: generic?.args,
    movements,
    participants,
  };
}

export interface PqFields {
  account?: string;
  factorySalt?: string;
  algorithm?: number;
  policyVersion?: number;
  publicKey?: string;
  signature?: string;
  publicKeyCommitment?: string;
  publicKeyBytes?: number;
  signatureBytes?: number;
}

export function pqFields(tx: RpcTransaction): PqFields | undefined {
  if (hexToNumber(tx.type) !== MINERVA_PQ_TX_TYPE) return undefined;
  const publicKey = tx.pqPublicKey && tx.pqPublicKey !== "0x" ? tx.pqPublicKey : undefined;
  return {
    account: normalizeAddress(tx.account) ?? normalizeAddress(tx.from),
    factorySalt: tx.factorySalt,
    algorithm: hexToNumber(tx.pqAlgorithm),
    policyVersion: hexToNumber(tx.policyVersion),
    publicKey,
    signature: tx.pqSignature,
    publicKeyCommitment: publicKey ? keccak256(publicKey as Hex) : undefined,
    publicKeyBytes: publicKey ? (publicKey.length - 2) / 2 : 0,
    signatureBytes: tx.pqSignature ? (tx.pqSignature.length - 2) / 2 : 0,
  };
}

export function isFaucetClaim(tx: { from?: string; to?: string | null; value?: string; input?: string; status?: string | number | null }) {
  const status = typeof tx.status === "number" ? tx.status : tx.status === "0x0" ? 0 : 1;
  return (
    tx.from === config.faucetAddress &&
    Boolean(tx.to) &&
    hexToBigInt(tx.value) !== 0n &&
    (!tx.input || tx.input === "0x") &&
    status !== 0
  );
}

export function classifyTransaction(tx: RpcTransaction, receipt: RpcReceipt, logs: ClassifiedLog[], decoded?: { functionName: string }) {
  const selector = tx.input?.slice(0, 10).toLowerCase();
  const selectorTags = selector ? functionSelectors[selector] ?? [] : [];
  const receiptTags = receipt.contractAddress ? ["contract-created"] : [];
  const logTags = logs.flatMap((log) => log.tags);
  const failed = receipt.status === "0x0" ? ["failed"] : [];
  const pq = hexToNumber(tx.type) === MINERVA_PQ_TX_TYPE ? ["pq-tx"] : [];
  const transfer = (!tx.input || tx.input === "0x") && hexToBigInt(tx.value) !== 0n ? ["native-transfer"] : [];
  const call = tx.input && tx.input.length > 2 && !receipt.contractAddress ? ["contract-call"] : [];
  const method = decoded ? [`call:${decoded.functionName}`] : [];
  const faucetTags = isFaucetClaim({
    from: normalizeAddress(receipt.from ?? tx.from),
    to: normalizeAddress(receipt.to ?? tx.to),
    value: tx.value,
    input: tx.input,
    status: receipt.status,
  })
    ? ["faucet-claim", "pq-native-transfer"]
    : [];
  return unique([...selectorTags, ...receiptTags, ...logTags, ...failed, ...pq, ...transfer, ...call, ...method, ...faucetTags]);
}
