export {
  MINERVA_ACCOUNT_CONTROL_REGISTRY,
  MINERVA_MLDSA65_PRECOMPILE,
  MINERVA_ACCOUNT_FACTORY,
  MINERVA_ACCOUNT_READINESS_REGISTRY,
  MINERVA_SECURITY_MODE_REGISTRY,
  minervaDevnet,
  minervaMainnet,
  minervaSystemContracts,
  minervaTestnet,
  MINERVA_TESTNET_EXPLORER_URL,
  MINERVA_TESTNET_FAUCET_URL,
  MINERVA_TESTNET_RPC_URL,
  MINERVA_TESTNET_SECONDARY_EXPLORER_URL,
  MINERVA_TESTNET_SECONDARY_FAUCET_URL,
  MINERVA_TESTNET_SECONDARY_RPC_URL,
  MINERVA_TESTNET_PQ_RELAYER_URL,
  MINERVA_MAINNET_RPC_URL,
  MINERVA_MAINNET_PQ_RELAYER_URL,
  MINERVA_MAINNET_EXPLORER_URL,
  MINERVA_MAINNET_INDEXER_URL,
  MINERVA_MAINNET_GENESIS_HASH,
  defaultMinervaExecutionRpcUrl,
  defaultMinervaRpcUrl,
  getConfiguredMinervaNetwork,
  getMinervaNetwork,
  getMinervaNetworkByChainId,
  minervaNetworks,
  walletAddEthereumChainParams,
  type Hex,
  type NativeCurrency,
  type MinervaContracts,
  type MinervaNetworkConfig,
  type MinervaNetworkName,
} from "@minervaquantum/chain-config";
export {
  MINERVA_PQ_ACCOUNT_DOMAIN,
  MINERVA_PQ_ALGORITHM_MLDSA65,
  MINERVA_PQ_TX_CONTEXT,
  MINERVA_PQ_TX_TYPE,
  MINERVA_PQ_TX_TYPE_HEX,
  ML_DSA_65_PUBLIC_KEY_BYTES,
  ML_DSA_65_SECRET_KEY_BYTES,
  ML_DSA_65_SIGNATURE_BYTES,
  MINERVA_DEVNET_PQ_SEED,
  MINERVA_ZERO_HASH,
  bytesToHex,
  controlCommitment,
  createViemTransport,
  deriveMinervaPQAccountAddress,
  generateMLDSA65KeyPair,
  hashMinervaPQTxV1,
  hexToBytes,
  sendRawMinervaPQTxV1,
  serializeMinervaPQTxV1,
  signMLDSA65,
  signMinervaPQTxV1,
  verifyMLDSA65,
  type Hex as PQHex,
  type MLDSA65KeyPair,
  type MLDSA65SignOptions,
  type MinervaPQAccessListEntry,
  type MinervaPQNumberish,
  type MinervaPQTxV1SignRequest,
  type MinervaPQTxV1SignResult,
  type MinervaPQTxV1Signed,
  type MinervaPQTxV1Unsigned,
} from "@minervaquantum/pq-native-tx";

import {
  defaultMinervaRpcUrl,
  minervaDevnet,
  minervaMainnet,
  minervaNetworks,
  minervaTestnet,
  type Hex,
  type MinervaNetworkConfig,
  type MinervaNetworkName,
} from "@minervaquantum/chain-config";
import {
  MINERVA_ZERO_HASH,
  controlCommitment,
  deriveMinervaPQAccountAddress,
  generateMLDSA65KeyPair,
  signMinervaPQTxV1,
  type MLDSA65KeyPair,
  type MinervaPQTxV1SignRequest,
  type MinervaPQTxV1SignResult,
} from "@minervaquantum/pq-native-tx";

export type MinervaBlockTag = "latest" | "pending" | "earliest" | "safe" | "finalized" | Hex;
export type MinervaQuantity = bigint | number | string;
export type MinervaRpcTransport = typeof fetch;

export interface MinervaClientOptions {
  network?: MinervaNetworkConfig;
  networkName?: MinervaNetworkName;
  rpcUrl?: string;
  fetch?: MinervaRpcTransport;
}

export interface MinervaCallRequest {
  from?: Hex;
  to: Hex;
  gas?: MinervaQuantity;
  gasPrice?: MinervaQuantity;
  value?: MinervaQuantity;
  data?: Hex;
}

export interface WaitForTransactionReceiptOptions {
  pollingIntervalMs?: number;
  timeoutMs?: number;
}

export interface MinervaTransactionReceipt {
  transactionHash: Hex;
  transactionIndex?: Hex;
  blockHash?: Hex;
  blockNumber?: Hex;
  from?: Hex;
  to?: Hex | null;
  cumulativeGasUsed?: Hex;
  gasUsed?: Hex;
  contractAddress?: Hex | null;
  logs?: unknown[];
  logsBloom?: Hex;
  status?: Hex;
  type?: Hex;
  [key: string]: unknown;
}

export interface MinervaPQAccount extends MLDSA65KeyPair {
  address: Hex;
  factorySalt: Hex;
}

export interface CreatePQAccountOptions {
  seed?: Uint8Array | Hex;
  factorySalt?: Hex;
}

export interface SendPQTransactionRequest extends Omit<MinervaPQTxV1SignRequest, "chainId"> {
  chainId?: MinervaPQTxV1SignRequest["chainId"];
}

export interface SendPQTransactionResult extends MinervaPQTxV1SignResult {
  transactionHash: Hex;
}

/** Result of minerva_getAccountControl: the control record the node enforces for native transactions. */
export interface MinervaAccountControl {
  account: Hex;
  blockNumber: Hex;
  controlRuleActive: boolean;
  deployed: boolean;
  exists: boolean;
  commitment: Hex;
  algorithm: Hex;
  policyVersion: Hex;
}

/** Result of minerva_getDeviceKey: the registry record of one device key of an account. */
export interface MinervaDeviceKey {
  account: Hex;
  commitment: Hex;
  blockNumber: Hex;
  exists: boolean;
  active: boolean;
  algorithm: Hex;
  enrolledVersion: Hex;
  /** The account's current control policy version, which the device key must carry. */
  policyVersion: Hex;
}

export interface MinervaClient {
  request<T>(method: string, params?: unknown[]): Promise<T>;
  readonly network: MinervaNetworkConfig;
  readonly rpcUrl: string;
  request<T>(method: string, params?: readonly unknown[]): Promise<T>;
  getChainId(): Promise<number>;
  assertChainId(): Promise<number>;
  getBlockNumber(): Promise<bigint>;
  getBalance(address: Hex, blockTag?: MinervaBlockTag): Promise<bigint>;
  getTransactionCount(address: Hex, blockTag?: MinervaBlockTag): Promise<bigint>;
  getCode(address: Hex, blockTag?: MinervaBlockTag): Promise<Hex>;
  call(request: MinervaCallRequest, blockTag?: MinervaBlockTag): Promise<Hex>;
  estimateGas(request: MinervaCallRequest): Promise<bigint>;
  sendRawTransaction(rawTransaction: Hex): Promise<Hex>;
  sendRawPQTransaction(rawTransaction: Hex): Promise<Hex>;
  getAccountControl(address: Hex, blockTag?: string): Promise<MinervaAccountControl>;
  getDeviceKey(address: Hex, commitment: Hex, blockTag?: string): Promise<MinervaDeviceKey>;
  getTransactionReceipt(transactionHash: Hex): Promise<MinervaTransactionReceipt | null>;
  waitForTransactionReceipt(
    transactionHash: Hex,
    options?: WaitForTransactionReceiptOptions,
  ): Promise<MinervaTransactionReceipt>;
  getAccountSecurityMode(address: Hex): Promise<unknown>;
  getAccountReadiness(address: Hex): Promise<unknown>;
  getSmartAccountDeploymentState(address: Hex): Promise<unknown>;
  getMiningStatus(): Promise<unknown>;
  getDifficulty(): Promise<unknown>;
  getHashrate(): Promise<unknown>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeHex(value: Hex, label: string): Hex {
  if (!/^0x[0-9a-fA-F]*$/.test(value) || value.length % 2 !== 0) {
    throw new Error(`${label} must be even-length 0x hex`);
  }
  return value.toLowerCase() as Hex;
}

function quantityToBigInt(value: Hex | null | undefined, label: string): bigint {
  if (value === null || value === undefined) throw new Error(`${label} missing JSON-RPC result`);
  if (!/^0x[0-9a-fA-F]+$/.test(value)) throw new Error(`${label} must be a JSON-RPC hex quantity`);
  return BigInt(value);
}

function quantityToHex(value: MinervaQuantity | undefined): Hex | undefined {
  if (value === undefined) return undefined;
  let next: bigint;
  if (typeof value === "bigint") next = value;
  else if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("quantity number must be a non-negative safe integer");
    next = BigInt(value);
  } else if (/^0x[0-9a-fA-F]+$/.test(value)) {
    next = BigInt(value);
  } else if (/^[0-9]+$/.test(value)) {
    next = BigInt(value);
  } else {
    throw new Error("quantity must be bigint, safe integer, decimal string, or hex quantity");
  }
  if (next < 0n) throw new Error("quantity must be non-negative");
  return `0x${next.toString(16)}` as Hex;
}

function omitUndefined<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as Partial<T>;
}

function callRequestToRpc(request: MinervaCallRequest): Record<string, unknown> {
  return omitUndefined({
    from: request.from,
    to: request.to,
    gas: quantityToHex(request.gas),
    gasPrice: quantityToHex(request.gasPrice),
    value: quantityToHex(request.value),
    data: request.data ?? "0x",
  });
}

export function createMinervaClient(options: MinervaClientOptions = {}): MinervaClient {
  const network =
    options.network ??
    (options.networkName ? (minervaNetworks[options.networkName] ?? minervaTestnet) : minervaTestnet);
  const rpcUrl = options.rpcUrl ?? defaultMinervaRpcUrl(network);
  const fetchImpl = options.fetch ?? fetch;
  let requestId = 1;

  const request = async <T>(method: string, params: readonly unknown[] = []): Promise<T> => {
    const response = await fetchImpl(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: requestId++, method, params }),
    });
    if (!response.ok) throw new Error(`${method} HTTP ${response.status}`);
    const payload = (await response.json()) as { result?: T; error?: { code?: number; message?: string; data?: unknown } };
    if (payload.error) throw new Error(payload.error.message ?? `${method} failed`);
    return payload.result as T;
  };

  const client: MinervaClient = {
    network,
    rpcUrl,
    request,
    async getChainId() {
      return Number(quantityToBigInt(await request<Hex>("eth_chainId"), "eth_chainId"));
    },
    async assertChainId() {
      const chainId = await client.getChainId();
      if (chainId !== network.chainId) {
        throw new Error(`Minerva chain ID mismatch: expected ${network.chainId}, got ${chainId}`);
      }
      return chainId;
    },
    async getBlockNumber() {
      return quantityToBigInt(await request<Hex>("eth_blockNumber"), "eth_blockNumber");
    },
    async getBalance(address, blockTag = "latest") {
      return quantityToBigInt(await request<Hex>("eth_getBalance", [address, blockTag]), "eth_getBalance");
    },
    async getTransactionCount(address, blockTag = "latest") {
      return quantityToBigInt(
        await request<Hex>("eth_getTransactionCount", [address, blockTag]),
        "eth_getTransactionCount",
      );
    },
    async getCode(address, blockTag = "latest") {
      return normalizeHex(await request<Hex>("eth_getCode", [address, blockTag]), "eth_getCode");
    },
    async call(callRequest, blockTag = "latest") {
      return normalizeHex(await request<Hex>("eth_call", [callRequestToRpc(callRequest), blockTag]), "eth_call");
    },
    async estimateGas(callRequest) {
      return quantityToBigInt(await request<Hex>("eth_estimateGas", [callRequestToRpc(callRequest)]), "eth_estimateGas");
    },
    async sendRawTransaction(rawTransaction) {
      return request<Hex>("eth_sendRawTransaction", [normalizeHex(rawTransaction, "rawTransaction")]);
    },
    async sendRawPQTransaction(rawTransaction) {
      return request<Hex>("minerva_sendRawPQTransaction", [normalizeHex(rawTransaction, "rawTransaction")]);
    },
    async getAccountControl(address, blockTag) {
      const params: unknown[] = [address];
      if (blockTag !== undefined) params.push(blockTag);
      return request<MinervaAccountControl>("minerva_getAccountControl", params);
    },
    async getDeviceKey(address, commitment, blockTag) {
      const params: unknown[] = [address, commitment];
      if (blockTag !== undefined) params.push(blockTag);
      return request<MinervaDeviceKey>("minerva_getDeviceKey", params);
    },
    async getTransactionReceipt(transactionHash) {
      return request<MinervaTransactionReceipt | null>("eth_getTransactionReceipt", [
        normalizeHex(transactionHash, "transactionHash"),
      ]);
    },
    async waitForTransactionReceipt(transactionHash, waitOptions = {}) {
      const pollingIntervalMs = waitOptions.pollingIntervalMs ?? 2_000;
      const timeoutMs = waitOptions.timeoutMs ?? 120_000;
      const started = Date.now();
      while (Date.now() - started <= timeoutMs) {
        const receipt = await client.getTransactionReceipt(transactionHash);
        if (receipt) return receipt;
        await sleep(pollingIntervalMs);
      }
      throw new Error(`timed out waiting for transaction receipt ${transactionHash}`);
    },
    async getAccountSecurityMode(address) {
      return request("minerva_getAccountSecurityMode", [address]);
    },
    async getAccountReadiness(address) {
      return request("minerva_getAccountReadiness", [address]);
    },
    async getSmartAccountDeploymentState(address) {
      return request("minerva_getSmartAccountDeploymentState", [address]);
    },
    async getMiningStatus() {
      return request("minerva_getMiningStatus");
    },
    async getDifficulty() {
      return request("minerva_getDifficulty");
    },
    async getHashrate() {
      return request("minerva_getHashrate");
    },
  };

  return client;
}

export function createPQAccount(options: CreatePQAccountOptions = {}): MinervaPQAccount {
  const factorySalt = options.factorySalt ?? MINERVA_ZERO_HASH;
  const keypair = generateMLDSA65KeyPair(options.seed);
  return {
    ...keypair,
    factorySalt,
    address: deriveMinervaPQAccountAddress(keypair.publicKey, factorySalt),
  };
}

export function signPQTransaction(
  client: Pick<MinervaClient, "network">,
  request: SendPQTransactionRequest,
): MinervaPQTxV1SignResult {
  return signMinervaPQTxV1({
    ...request,
    chainId: request.chainId ?? client.network.chainId,
  });
}

/**
 * Resolves the policy version a native transaction must carry. For a deployed
 * account the node enforces the AccountControlRegistry record, so the signing
 * key must be the account's current control key and the version must match.
 * Counterfactual accounts use version 0.
 */
/**
 * Policy version a MinervaPQTxV1 from `account` signed by `pqPublicKey` must carry:
 * 0 for a counterfactual account; the registry's version for the control key or
 * an active device key of a deployed account. Throws for a rotated-out control key
 * and for a revoked device key, so a stale key fails before anything is sent.
 */
export async function resolvePolicyVersion(
  client: Pick<MinervaClient, "getAccountControl" | "getDeviceKey">,
  account: Hex,
  pqPublicKey: Hex,
): Promise<number> {
  const control = await client.getAccountControl(account);
  if (!control.deployed || !control.exists) return 0;
  const commitment = controlCommitment(pqPublicKey);
  if (control.commitment.toLowerCase() === commitment.toLowerCase()) return Number(control.policyVersion);
  const device = await client.getDeviceKey(account, commitment);
  if (device.exists && device.active) return Number(device.policyVersion);
  if (device.exists) {
    throw new Error(`signing key is a revoked device key of ${account} (policy version ${Number(device.policyVersion)})`);
  }
  throw new Error(
    `signing key is not the current control key of ${account}; it was rotated out (policy version ${Number(control.policyVersion)})`,
  );
}

export async function sendPQTransaction(
  client: Pick<MinervaClient, "network" | "sendRawPQTransaction" | "getAccountControl" | "getDeviceKey">,
  request: SendPQTransactionRequest,
): Promise<SendPQTransactionResult> {
  if (request.policyVersion === undefined) {
    // A rotated account must be named explicitly (its key no longer derives the address).
    const account = request.account ?? deriveMinervaPQAccountAddress(request.pqPublicKey, request.factorySalt);
    request = { ...request, account, policyVersion: await resolvePolicyVersion(client, account, request.pqPublicKey) };
  }
  const signed = signPQTransaction(client, request);
  return {
    ...signed,
    transactionHash: await client.sendRawPQTransaction(signed.rawTransaction),
  };
}

export async function getMrvBalance(client: Pick<MinervaClient, "getBalance">, address: Hex): Promise<bigint> {
  return client.getBalance(address);
}

export async function getAccountSecurityMode(
  client: Pick<MinervaClient, "getAccountSecurityMode">,
  address: Hex,
): Promise<unknown> {
  return client.getAccountSecurityMode(address);
}

export async function getAccountReadiness(
  client: Pick<MinervaClient, "getAccountReadiness">,
  address: Hex,
): Promise<unknown> {
  return client.getAccountReadiness(address);
}

export async function getSmartAccountDeploymentState(
  client: Pick<MinervaClient, "getSmartAccountDeploymentState">,
  address: Hex,
): Promise<unknown> {
  return client.getSmartAccountDeploymentState(address);
}

export * from "./dev-flows.js";
