/**
 * Account, faucet, indexer, submission, rotation, simulation and message-proof
 * helpers used by the Minerva wallet. This module carries the API that the
 * wallet already consumed from the published @minervaquantum/sdk 0.2.0, ported into
 * the network repository as the source of truth and adapted to Minerva:
 *
 * - raw submission uses `minerva_sendRawPQTransaction`;
 * - native transactions carry the account's current policy version and name
 *   the account explicitly, so a rotated account keeps working with its new key
 *   and a rotated-out key is refused before anything is sent;
 * - the default network is the local Minerva devnet.
 */
import {
  decodeFunctionResult,
  encodeFunctionData,
  getAddress,
  isAddress,
  keccak256,
  parseAbi,
  stringToHex,
} from "viem";
import {
  defaultMinervaRpcUrl,
  getMinervaNetworkByChainId,
  minervaDevnet,
  minervaNetworks,
  type Hex,
  type MinervaNetworkConfig,
} from "@minervaquantum/chain-config";
import {
  MINERVA_ZERO_HASH,
  controlCommitment,
  deriveMinervaPQAccountAddress,
  signMLDSA65,
  signMinervaPQTxV1,
  verifyMLDSA65,
} from "@minervaquantum/pq-native-tx";
import {
  createMinervaClient,
  type MinervaAccountControl,
  type MinervaClient,
  type MinervaClientOptions,
} from "./index.js";

export type MinervaPQTxV1SubmitMethod =
  | "minerva_sendRawPQTransaction"
  | "minerva_sendRawPQTransaction"
  | "eth_sendRawTransaction";
export type MinervaMessageKind = "message" | "typedData";
export type MinervaRawTransactionType = "MinervaPQTxV1" | "MinervaPQTxV1";

export interface MinervaSdkConfig extends MinervaClientOptions {
  chainId?: number | string;
  faucetUrl?: string;
  pqRelayerUrl?: string;
  indexerUrl?: string;
  explorerUrl?: string;
}

export interface MinervaIndexerTransaction {
  hash: Hex;
  blockNumber?: number;
  from?: Hex;
  to?: Hex | null;
  value?: string;
  status?: string;
  contractAddress?: Hex | null;
  tags: string[];
  logs?: MinervaIndexerEvent[];
}

export interface MinervaIndexerEvent {
  id: string;
  type: string;
  address: Hex;
  blockNumber: number;
  transactionHash: Hex;
  logIndex?: number;
  tags: string[];
  decoded?: Record<string, string>;
}

export interface MinervaIndexedAddressActivity {
  address: Hex;
  transactionHashes?: Hex[];
  eventIds?: string[];
  tags?: string[];
  indexedAt?: string;
  transactions: MinervaIndexerTransaction[];
  events: MinervaIndexerEvent[];
}

export interface MinervaIndexedTransactionResponse {
  transaction?: MinervaIndexerTransaction;
  [key: string]: unknown;
}

export interface MinervaPQAccountProofResponse {
  account?: {
    address: Hex;
    pqPublicKeyCommitment?: Hex;
    created?: MinervaIndexerEvent;
    executions: MinervaIndexerEvent[];
    rotations: MinervaIndexerEvent[];
    actionCount: number;
    firstBlock?: number;
    lastBlock?: number;
  };
  bundle?: unknown;
  [key: string]: unknown;
}

export interface MinervaFaucetProofResponse {
  claim?: {
    txHash: Hex;
    blockNumber: number;
    recipient?: Hex | null;
    amountWei?: string;
    status?: string;
    hasPriorPQTreasuryTopUp: boolean;
    pqTreasuryTopUp?: MinervaIndexerEvent;
  };
  bundle?: unknown;
  [key: string]: unknown;
}

export interface MinervaAccountSnapshot {
  address: Hex;
  chainId: number;
  balanceWei: bigint;
  deployed: boolean;
  latestBlock: bigint;
  chainName: string;
  nativeCurrencySymbol: string;
  code?: Hex;
  rpcUrl: string;
  mrv?: {
    deployment?: unknown;
    readiness?: unknown;
    securityMode?: unknown;
  };
}

export interface MinervaFaucetReceipt {
  ok: boolean;
  address: Hex;
  hash: Hex;
  amountWei: string;
  createdAt: string;
  blockNumber?: string;
  signerMode?: "PQ Native";
  rawTransactionType?: MinervaRawTransactionType;
  deploymentTransactionHash?: Hex;
  deploymentBlockNumber?: string;
  deployed?: boolean;
  accountFactory?: Hex;
  explorerUrl?: string;
}

export interface MinervaPQAccountState {
  ok: boolean;
  chainId: number;
  accountAddress: Hex;
  deployed: boolean;
  nonce: string;
  balanceWei: string;
  balanceMrv: string;
  publicKey: Hex;
  publicKeyCommitment: Hex;
  nativeTransactionNonce?: string;
  smartAccountNonce?: string;
  signerMode?: "PQ Native";
  rawTransactionType?: MinervaRawTransactionType;
  latestBlock: string;
  salt: Hex;
  /** Control-policy version the node enforces (0 before any rotation). */
  policyVersion: string;
  /** keccak256 of the account's current control key, from the registry (zero if none). */
  controlKeyCommitment: Hex;
  /** Whether `publicKey` is the account's current control key. */
  keyIsCurrent: boolean;
}

export interface MinervaPQDeployReceipt {
  accountAddress: Hex;
  deployed: boolean;
  transactionHash?: Hex;
  faucetTransactionHash?: Hex;
  deploymentBlockNumber?: string;
}

export interface MinervaPQAuthorization {
  accountAddress: Hex;
  target: Hex;
  valueWei: string;
  data: Hex;
  nonce: string;
  message: Hex;
}

export interface MinervaPQRotationAuthorization {
  accountAddress: Hex;
  newPublicKey: Hex;
  nonce: string;
  message: Hex;
}

export interface MinervaPQRawSubmitReceipt {
  ok: boolean;
  network?: string;
  chainId?: number;
  transactionHash: Hex;
  blockNumber?: string;
  status: string;
  signerMode?: "PQ Native";
  rawTransactionType?: MinervaRawTransactionType;
}

export interface MinervaPQTransferReceipt {
  ok: boolean;
  accountAddress: Hex;
  target: Hex;
  valueWei: string;
  data: Hex;
  nonce: string;
  transactionHash: Hex;
  blockNumber: string;
  status: string;
  deploymentTransactionHash?: Hex;
  signerMode?: "PQ Native";
  rawTransactionType?: MinervaRawTransactionType;
  policyVersion: string;
}

export interface MinervaPQRotationReceipt {
  ok: boolean;
  accountAddress: Hex;
  newPublicKey: Hex;
  newPublicKeyCommitment: Hex;
  nonce: string;
  transactionHash: Hex;
  blockNumber: string;
  status: string;
  deploymentTransactionHash?: Hex;
  signerMode?: "PQ Native";
  rawTransactionType?: MinervaRawTransactionType;
  policyVersion: string;
}

export interface MinervaSimulationRequest {
  from: Hex;
  to: Hex;
  valueWei: bigint;
  data?: Hex;
}

export interface MinervaSimulationResult {
  willSucceed: boolean;
  revertReason?: string;
  gasEstimate?: bigint;
  gasPriceWei?: bigint;
  maxFeeWei?: bigint;
  totalOutWei: bigint;
  senderBalanceBeforeWei: bigint;
  senderBalanceAfterWei: bigint;
  insufficientFunds: boolean;
}

export interface MinervaPQFeeCaps {
  gasTipCap: bigint;
  gasFeeCap: bigint;
  gasPriceWei?: bigint;
}

export interface MinervaNetworkVerificationCheck {
  id: string;
  ok: boolean;
  expected?: unknown;
  actual?: unknown;
  error?: string;
}

export interface MinervaNetworkVerification {
  ok: boolean;
  chainId?: number;
  rpcUrl: string;
  explorerUrl: string;
  indexerUrl: string;
  contracts: MinervaNetworkConfig["contracts"];
  checks: MinervaNetworkVerificationCheck[];
}

export interface MinervaMessageHashRequest {
  address: Hex;
  chainId?: number | string;
  message: string | Hex | Uint8Array | unknown;
  kind?: MinervaMessageKind;
}

export interface MinervaMessageSignRequest extends Omit<MinervaMessageHashRequest, "address"> {
  address?: Hex;
  pqPublicKey: Hex;
  pqPrivateKey: Hex;
  factorySalt?: Hex;
  keyVersion?: number | string;
  kind?: MinervaMessageKind;
}

export interface MinervaMessageProof {
  address: Hex;
  chainId: number;
  algorithm: "ML-DSA-65";
  publicKey?: Hex;
  publicKeyCommitment: Hex;
  keyVersion: string;
  kind: MinervaMessageKind;
  messageHash: Hex;
  signature: Hex;
}

export type MinervaSdkErrorCode =
  | "CONFIG_ERROR"
  | "NETWORK_ERROR"
  | "HTTP_ERROR"
  | "RPC_ERROR"
  | "INDEXER_ERROR"
  | "FAUCET_ERROR"
  | "PQ_SUBMIT_ERROR"
  | "VALIDATION_ERROR";

export class MinervaSdkError extends Error {
  readonly code: MinervaSdkErrorCode;
  readonly details?: unknown;
  readonly cause?: unknown;

  constructor(code: MinervaSdkErrorCode, message: string, options: { cause?: unknown; details?: unknown } = {}) {
    super(message);
    this.name = "MinervaSdkError";
    this.code = code;
    this.cause = options.cause;
    this.details = options.details;
  }
}

const minervaAccountAbi = parseAbi([
  "function nonce() view returns (uint256)",
  "function executeMessage(uint256 expectedNonce,address target,uint256 value,bytes data) view returns (bytes)",
  "function executePQ(address target,uint256 value,bytes data,uint256 expectedNonce,bytes signature) returns (bytes)",
  "function rotateMessage(uint256 expectedNonce,bytes newPQPublicKey) view returns (bytes)",
  "function rotatePQKey(bytes newPQPublicKey,uint256 expectedNonce,bytes signature)",
  "function enrollMessage(uint256 expectedNonce,bytes devicePublicKey,address[] targets,uint128 valueLimit,uint64 window,uint64 expiry) view returns (bytes)",
  "function enrollDeviceKey(bytes devicePublicKey,address[] targets,uint128 valueLimit,uint64 window,uint64 expiry,uint256 expectedNonce,bytes signature)",
  "function revokeMessage(uint256 expectedNonce,bytes32 commitment) view returns (bytes)",
  "function revokeDeviceKey(bytes32 commitment,uint256 expectedNonce,bytes signature)",
  "function executeNative(address target,uint256 value,bytes data) returns (bytes)",
  "function deviceScopes(bytes32 commitment) view returns (bool enrolled,bool active,bool anyTarget,uint64 expiry,uint64 window,uint64 windowStart,uint128 valueLimit,uint128 spent)",
  "function deviceTargets(bytes32 commitment,address target) view returns (bool)",
]);

const LOCAL_DEVNET_INDEXER_URL = "http://127.0.0.1:18549";
const MINERVA_MESSAGE_CONTEXT = "MINERVA_MESSAGE_V1";
const MIN_PQ_GAS_TIP_CAP_WEI = 1_000_000_000n;
const MIN_PQ_GAS_FEE_CAP_WEI = 2_000_000_000n;
const PQ_REPLACEMENT_RETRY_LIMIT = 2;
const RAW_TRANSACTION_TYPE: MinervaRawTransactionType = "MinervaPQTxV1";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function resolveNetworkConfig(config: MinervaSdkConfig = {}): MinervaNetworkConfig {
  if (config.network) return config.network;
  if (config.networkName && Object.hasOwn(minervaNetworks, config.networkName)) {
    return minervaNetworks[config.networkName];
  }
  if (config.chainId !== undefined) {
    const chainId = Number(config.chainId);
    const network = Number.isFinite(chainId) ? getMinervaNetworkByChainId(chainId) : undefined;
    if (network) return network;
  }
  return minervaDevnet;
}

function fetchForConfig(config: MinervaSdkConfig = {}): typeof fetch {
  return config.fetch ?? fetch;
}

function rpcUrlForSdkConfig(config: MinervaSdkConfig = {}): string {
  return config.rpcUrl ?? defaultMinervaRpcUrl(resolveNetworkConfig(config));
}

function faucetUrlForSdkConfig(config: MinervaSdkConfig = {}): string {
  const network = resolveNetworkConfig(config);
  const faucetUrl = config.faucetUrl ?? network.faucetUrls[0];
  if (faucetUrl) return faucetUrl;
  throw new MinervaSdkError(
    "CONFIG_ERROR",
    `no default faucet URL configured for ${network.name} (${network.chainId}); pass faucetUrl explicitly`,
    { details: { network: network.name, chainId: network.chainId } },
  );
}

function pqRelayerUrlForSdkConfig(config: MinervaSdkConfig = {}): string {
  return config.pqRelayerUrl ?? faucetUrlForSdkConfig(config);
}

function explorerUrlForSdkConfig(config: MinervaSdkConfig = {}): string {
  const network = resolveNetworkConfig(config);
  const explorerUrl = config.explorerUrl ?? network.blockExplorerUrls[0];
  if (explorerUrl) return explorerUrl;
  throw new MinervaSdkError(
    "CONFIG_ERROR",
    `no default explorer URL configured for ${network.name} (${network.chainId}); pass explorerUrl explicitly`,
    { details: { network: network.name, chainId: network.chainId } },
  );
}

function assertHexBytes(value: Hex, label: string, expectedBytes?: number): Hex {
  if (!/^0x[0-9a-fA-F]*$/.test(value)) throw new Error(`${label} must be 0x-prefixed hex`);
  const byteLength = (value.length - 2) / 2;
  if (!Number.isInteger(byteLength)) throw new Error(`${label} must have an even number of hex characters`);
  if (expectedBytes !== undefined && byteLength !== expectedBytes) {
    throw new Error(`${label} must be ${expectedBytes} bytes, got ${byteLength}`);
  }
  return value.toLowerCase() as Hex;
}

function normalizeHexValue(value: Hex, label: string): Hex {
  return assertHexBytes(value, label);
}

function normalizeAddress(value: Hex | string, label = "address"): Hex {
  if (!isAddress(value)) throw new Error(`${label} must be a valid 0x address`);
  return getAddress(value) as Hex;
}

function decodeHexQuantity(value: unknown): bigint | undefined {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]+$/.test(value)) return undefined;
  try {
    return BigInt(value);
  } catch {
    return undefined;
  }
}

function quantityToBigInt(value: string | bigint | number, label: string): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} must be a non-negative safe integer`);
    return BigInt(value);
  }
  const trimmed = value.trim();
  if (/^0x[0-9a-fA-F]+$/.test(trimmed) || /^[0-9]+$/.test(trimmed)) return BigInt(trimmed);
  throw new Error(`${label} must be a decimal string, hex quantity, or bigint`);
}

function quantityToHexString(value: bigint): Hex {
  return `0x${value.toString(16)}`;
}

function bigintToDecimal(value: bigint): string {
  return value.toString(10);
}

function formatMrvFromWei(wei: bigint): string {
  const whole = wei / 1_000_000_000_000_000_000n;
  const fraction = wei % 1_000_000_000_000_000_000n;
  if (fraction === 0n) return whole.toString();
  const fractionText = fraction.toString().padStart(18, "0").replace(/0+$/, "").slice(0, 6);
  return `${whole}.${fractionText}`;
}

function isReplacementUnderpricedError(error: unknown): boolean {
  return /replacement transaction underpriced|transaction underpriced/i.test(errorMessage(error));
}

function clientForSdkConfig(config: MinervaSdkConfig = {}): MinervaClient {
  const network = resolveNetworkConfig(config);
  return createMinervaClient({
    network,
    rpcUrl: rpcUrlForSdkConfig(config),
    fetch: config.fetch,
  });
}

async function optional<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch {
    return undefined;
  }
}

function codeForFallback(fallbackMessage: string, otherwise: MinervaSdkErrorCode): MinervaSdkErrorCode {
  if (fallbackMessage.includes("indexer")) return "INDEXER_ERROR";
  if (fallbackMessage.includes("faucet")) return "FAUCET_ERROR";
  if (fallbackMessage.includes("PQ relayer")) return "PQ_SUBMIT_ERROR";
  return otherwise;
}

async function fetchJson<T>(
  url: string,
  config: MinervaSdkConfig,
  init: RequestInit = {},
  fallbackMessage = "Minerva request failed",
): Promise<T> {
  let response: Response;
  try {
    response = await fetchForConfig(config)(url, init);
  } catch (error) {
    throw new MinervaSdkError(codeForFallback(fallbackMessage, "NETWORK_ERROR"), `${fallbackMessage} at ${url}. Detail: ${errorMessage(error)}`, {
      cause: error,
      details: { url },
    });
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }
  const failed =
    !response.ok || (payload !== null && typeof payload === "object" && "ok" in payload && (payload as { ok?: unknown }).ok === false);
  if (failed) {
    const message =
      payload !== null && typeof payload === "object" && "error" in payload && typeof (payload as { error?: unknown }).error === "string"
        ? ((payload as { error: string }).error)
        : `${fallbackMessage} with HTTP ${response.status}`;
    throw new MinervaSdkError(codeForFallback(fallbackMessage, "HTTP_ERROR"), message, {
      details: { url, status: response.status, payload },
    });
  }
  return payload as T;
}

async function readMinervaAccountContract<T>(
  client: MinervaClient,
  address: Hex,
  functionName: "nonce" | "executeMessage" | "rotateMessage" | "enrollMessage" | "revokeMessage" | "deviceScopes" | "deviceTargets",
  args: readonly unknown[] = [],
): Promise<T> {
  const data = encodeFunctionData({ abi: minervaAccountAbi, functionName, args: args as never });
  const result = await client.call({ to: address, data });
  return decodeFunctionResult({ abi: minervaAccountAbi, functionName, data: result }) as T;
}

// ------------------------------------------------------------------ explorer

export function defaultMinervaIndexerUrl(config: MinervaSdkConfig = {}): string {
  if (config.indexerUrl) return config.indexerUrl;
  const network = resolveNetworkConfig(config);
  // The public indexer lives next to the RPC on the same host (nginx routes /rpc and /api/indexer).
  const rpcUrl = network.rpcUrls[0];
  if (!rpcUrl || /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(rpcUrl)) return LOCAL_DEVNET_INDEXER_URL;
  return `${new URL(rpcUrl).origin}/api/indexer`;
}

export function explorerTxUrl(hash: string, config: MinervaSdkConfig = {}): string {
  return `${explorerUrlForSdkConfig(config).replace(/\/$/, "")}/tx/${hash}`;
}

export function explorerAddressUrl(address: string, config: MinervaSdkConfig = {}): string {
  return `${explorerUrlForSdkConfig(config).replace(/\/$/, "")}/address/${normalizeAddress(address)}`;
}

export function explorerProofUrl(path: string, config: MinervaSdkConfig = {}): string {
  const normalizedPath = path.replace(/^\/+/, "");
  return `${explorerUrlForSdkConfig(config).replace(/\/$/, "")}/${normalizedPath.startsWith("proofs/") ? normalizedPath : `proofs/${normalizedPath}`}`;
}

async function indexerFetch<T>(path: string, config: MinervaSdkConfig = {}): Promise<T> {
  const base = defaultMinervaIndexerUrl(config).replace(/\/$/, "");
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  return fetchJson<T>(url, config, { headers: { accept: "application/json" } }, "Minerva indexer request failed");
}

export async function readMinervaTransaction(hash: Hex, config: MinervaSdkConfig = {}): Promise<MinervaIndexedTransactionResponse> {
  return indexerFetch(`/tx/${normalizeHexValue(hash, "transactionHash")}`, config);
}

export async function readMinervaPQAccountProof(address: Hex, config: MinervaSdkConfig = {}): Promise<MinervaPQAccountProofResponse> {
  return indexerFetch(`/proofs/pq-accounts/${normalizeAddress(address)}`, config);
}

export async function readMinervaFaucetProof(addressOrHash: Hex, config: MinervaSdkConfig = {}): Promise<MinervaFaucetProofResponse> {
  const normalized = isAddress(addressOrHash) ? normalizeAddress(addressOrHash) : normalizeHexValue(addressOrHash, "addressOrHash");
  return indexerFetch(`/proofs/faucet/${normalized}`, config);
}

export async function readMinervaAccountActivity(address: Hex, config: MinervaSdkConfig = {}): Promise<MinervaIndexedAddressActivity> {
  const normalizedAddress = normalizeAddress(address);
  const activity = await indexerFetch<Partial<MinervaIndexedAddressActivity>>(`/address/${normalizedAddress}`, config);
  return {
    address: normalizedAddress,
    transactionHashes: activity.transactionHashes ?? [],
    eventIds: activity.eventIds ?? [],
    tags: activity.tags ?? [],
    indexedAt: activity.indexedAt,
    transactions: activity.transactions ?? [],
    events: activity.events ?? [],
  };
}

// ------------------------------------------------------------------ accounts

export async function readMinervaAccountSnapshot(address: Hex, config: MinervaSdkConfig = {}): Promise<MinervaAccountSnapshot> {
  const normalizedAddress = normalizeAddress(address);
  const client = clientForSdkConfig(config);
  const [balanceWei, code, latestBlock] = await Promise.all([
    client.getBalance(normalizedAddress),
    client.getCode(normalizedAddress),
    client.getBlockNumber(),
  ]);
  const mrv = {
    deployment: await optional(() => client.getSmartAccountDeploymentState(normalizedAddress)),
    readiness: await optional(() => client.getAccountReadiness(normalizedAddress)),
    securityMode: await optional(() => client.getAccountSecurityMode(normalizedAddress)),
  };
  return {
    address: normalizedAddress,
    chainId: client.network.chainId,
    balanceWei,
    deployed:
      mrv.deployment !== null && typeof mrv.deployment === "object" && "deployed" in mrv.deployment
        ? Boolean((mrv.deployment as { deployed?: unknown }).deployed)
        : code !== "0x",
    latestBlock,
    chainName: client.network.name,
    nativeCurrencySymbol: client.network.nativeCurrency.symbol,
    code,
    rpcUrl: client.rpcUrl,
    mrv,
  };
}

export async function requestMinervaFaucet(
  address: Hex,
  config: MinervaSdkConfig = {},
  account?: { publicKey?: Hex; salt?: Hex; deployAccount?: boolean },
): Promise<MinervaFaucetReceipt> {
  const faucetUrl = faucetUrlForSdkConfig(config).replace(/\/$/, "");
  return fetchJson<MinervaFaucetReceipt>(
    `${faucetUrl}/faucet/request`,
    config,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        address: normalizeAddress(address),
        publicKey: account?.publicKey,
        salt: account?.salt,
        deployAccount: account?.deployAccount,
      }),
    },
    "Minerva faucet request failed",
  );
}

async function readControl(client: MinervaClient, accountAddress: Hex): Promise<MinervaAccountControl | undefined> {
  return optional(() => client.getAccountControl(accountAddress));
}

export async function readMinervaPQAccount(args: { publicKey: Hex; salt?: Hex }, config: MinervaSdkConfig = {}): Promise<MinervaPQAccountState> {
  const publicKey = assertHexBytes(args.publicKey, "publicKey");
  const salt = assertHexBytes(args.salt ?? MINERVA_ZERO_HASH, "salt", 32);
  const accountAddress = deriveMinervaPQAccountAddress(publicKey, salt);
  const snapshot = await readMinervaAccountSnapshot(accountAddress, config);
  const client = clientForSdkConfig(config);
  const smartAccountNonce = snapshot.deployed
    ? await optional(() => readMinervaAccountContract<bigint>(client, accountAddress, "nonce"))
    : undefined;
  const nativeTransactionNonce = await client.getTransactionCount(accountAddress, "pending");
  const control = await readControl(client, accountAddress);
  const commitment = controlCommitment(publicKey);
  const keyIsCurrent = !control || !control.deployed || !control.exists || control.commitment.toLowerCase() === commitment.toLowerCase();
  return {
    ok: true,
    chainId: snapshot.chainId,
    accountAddress,
    deployed: snapshot.deployed,
    nonce: bigintToDecimal(smartAccountNonce ?? 0n),
    balanceWei: bigintToDecimal(snapshot.balanceWei),
    balanceMrv: formatMrvFromWei(snapshot.balanceWei),
    publicKey,
    publicKeyCommitment: commitment,
    nativeTransactionNonce: bigintToDecimal(nativeTransactionNonce),
    smartAccountNonce: smartAccountNonce === undefined ? undefined : bigintToDecimal(smartAccountNonce),
    signerMode: "PQ Native",
    rawTransactionType: RAW_TRANSACTION_TYPE,
    latestBlock: bigintToDecimal(snapshot.latestBlock),
    salt,
    policyVersion: control && control.deployed && control.exists ? String(Number(control.policyVersion)) : "0",
    controlKeyCommitment: control?.commitment ?? MINERVA_ZERO_HASH,
    keyIsCurrent,
  };
}

export async function deployMinervaAccount(args: { publicKey: Hex; salt?: Hex }, config: MinervaSdkConfig = {}): Promise<MinervaPQDeployReceipt> {
  const account = await readMinervaPQAccount(args, config);
  if (account.deployed) return { accountAddress: account.accountAddress, deployed: true };
  const faucetReceipt = await requestMinervaFaucet(account.accountAddress, config, {
    publicKey: args.publicKey,
    salt: account.salt,
    deployAccount: true,
  });
  return {
    accountAddress: account.accountAddress,
    deployed: faucetReceipt.deployed ?? Boolean(faucetReceipt.deploymentTransactionHash),
    transactionHash: faucetReceipt.deploymentTransactionHash,
    faucetTransactionHash: faucetReceipt.hash,
    deploymentBlockNumber: faucetReceipt.deploymentBlockNumber,
  };
}

export async function readMinervaPQTransferAuthorization(
  args: { accountAddress: Hex; target: Hex; valueWei: string | bigint; data?: Hex },
  config: MinervaSdkConfig = {},
): Promise<MinervaPQAuthorization> {
  const client = clientForSdkConfig(config);
  const accountAddress = normalizeAddress(args.accountAddress, "accountAddress");
  const target = normalizeAddress(args.target, "target");
  const valueWei = BigInt(args.valueWei);
  const data = assertHexBytes(args.data ?? "0x", "data");
  const nonce = await readMinervaAccountContract<bigint>(client, accountAddress, "nonce");
  const message = await readMinervaAccountContract<Hex>(client, accountAddress, "executeMessage", [nonce, target, valueWei, data]);
  return { accountAddress, target, valueWei: valueWei.toString(), data, nonce: nonce.toString(), message };
}

// ---------------------------------------------------------------- submission

async function pqRelayerFetch<T>(path: string, config: MinervaSdkConfig = {}, body?: unknown): Promise<T> {
  const url = `${pqRelayerUrlForSdkConfig(config).replace(/\/$/, "")}${path}`;
  return fetchJson<T>(
    url,
    config,
    {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    },
    "Minerva PQ relayer request failed",
  );
}

export async function submitMinervaPQRawTransaction(
  rawTransaction: Hex,
  config: MinervaSdkConfig = {},
  method: MinervaPQTxV1SubmitMethod = "minerva_sendRawPQTransaction",
): Promise<MinervaPQRawSubmitReceipt> {
  const raw = assertHexBytes(rawTransaction, "rawTransaction");
  const client = clientForSdkConfig(config);
  const submitViaRpc = async (): Promise<MinervaPQRawSubmitReceipt> => ({
    ok: true,
    chainId: client.network.chainId,
    transactionHash: await client.request<Hex>(method, [raw]),
    blockNumber: "0",
    status: "pending",
    signerMode: "PQ Native",
    rawTransactionType: RAW_TRANSACTION_TYPE,
  });
  const submitViaRelayer = () => pqRelayerFetch<MinervaPQRawSubmitReceipt>("/pq-dev/send-raw", config, { rawTransaction: raw });
  if (config.pqRelayerUrl) {
    try {
      return await submitViaRelayer();
    } catch (relayerError) {
      try {
        return await submitViaRpc();
      } catch (rpcError) {
        throw new Error(
          `Could not submit MinervaPQTxV1. Relayer failed: ${errorMessage(relayerError)}; RPC ${method} failed: ${errorMessage(rpcError)}`,
        );
      }
    }
  }
  return submitViaRpc();
}

export async function readMinervaPQFeeCaps(config: MinervaSdkConfig = {}, attempt = 0): Promise<MinervaPQFeeCaps> {
  const client = clientForSdkConfig(config);
  const gasPriceWei = decodeHexQuantity(await optional(() => client.request<Hex>("eth_gasPrice", [])));
  const multiplier = 1n << BigInt(Math.max(0, attempt));
  const baseTipCap = gasPriceWei !== undefined && gasPriceWei > MIN_PQ_GAS_TIP_CAP_WEI ? gasPriceWei : MIN_PQ_GAS_TIP_CAP_WEI;
  const baseFeeCap = gasPriceWei !== undefined && gasPriceWei * 2n > MIN_PQ_GAS_FEE_CAP_WEI ? gasPriceWei * 2n : MIN_PQ_GAS_FEE_CAP_WEI;
  return { gasTipCap: baseTipCap * multiplier, gasFeeCap: baseFeeCap * multiplier, gasPriceWei };
}

/// Resolves the policy version for a native call from `accountAddress` signed by
/// `publicKey`, refusing a key that the registry no longer recognises.
async function policyVersionFor(client: MinervaClient, accountAddress: Hex, publicKey: Hex): Promise<number> {
  const control = await readControl(client, accountAddress);
  if (!control || !control.deployed || !control.exists) return 0;
  const commitment = controlCommitment(publicKey);
  if (control.commitment.toLowerCase() === commitment.toLowerCase()) return Number(control.policyVersion);
  const device = await optional(() => client.getDeviceKey(accountAddress, commitment));
  if (device?.exists && device.active) return Number(device.policyVersion);
  if (device?.exists) {
    throw new MinervaSdkError(
      "VALIDATION_ERROR",
      `signing key is a revoked device key of ${accountAddress} (policy version ${Number(device.policyVersion)})`,
      { details: { accountAddress, policyVersion: Number(device.policyVersion) } },
    );
  }
  throw new MinervaSdkError(
    "VALIDATION_ERROR",
    `signing key is not the current control key of ${accountAddress}; it was rotated out (policy version ${Number(control.policyVersion)})`,
    { details: { accountAddress, policyVersion: Number(control.policyVersion) } },
  );
}

async function sendNativeAccountCall(params: {
  accountAddress: Hex;
  callData: Hex;
  publicKey: Hex;
  privateKey: Hex;
  salt: Hex;
  nativeTransactionNonce?: string | bigint;
  gas?: string | bigint;
  config: MinervaSdkConfig;
}): Promise<{ receipt: MinervaPQRawSubmitReceipt; policyVersion: number }> {
  const client = clientForSdkConfig(params.config);
  const policyVersion = await policyVersionFor(client, params.accountAddress, params.publicKey);
  const nativeTransactionNonce =
    params.nativeTransactionNonce !== undefined
      ? quantityToBigInt(params.nativeTransactionNonce, "nativeTransactionNonce")
      : await client.getTransactionCount(params.accountAddress, "pending");
  let receipt: MinervaPQRawSubmitReceipt | undefined;
  let submitError: unknown;
  for (let attempt = 0; attempt <= PQ_REPLACEMENT_RETRY_LIMIT; attempt++) {
    const feeCaps = await readMinervaPQFeeCaps(params.config, attempt);
    const signed = signMinervaPQTxV1({
      chainId: client.network.chainId,
      nonce: nativeTransactionNonce,
      gasTipCap: feeCaps.gasTipCap,
      gasFeeCap: feeCaps.gasFeeCap,
      gas: params.gas ?? "2000000",
      account: params.accountAddress,
      factorySalt: params.salt,
      to: params.accountAddress,
      value: 0n,
      data: params.callData,
      pqPublicKey: params.publicKey,
      pqPrivateKey: params.privateKey,
      policyVersion,
    });
    try {
      receipt = await submitMinervaPQRawTransaction(signed.rawTransaction, params.config);
      break;
    } catch (error) {
      submitError = error;
      if (!isReplacementUnderpricedError(error) || attempt === PQ_REPLACEMENT_RETRY_LIMIT) throw error;
    }
  }
  if (!receipt) throw submitError instanceof Error ? submitError : new Error(errorMessage(submitError));
  return { receipt, policyVersion };
}

export async function sendMinervaPQTransfer(
  args: {
    accountAddress: Hex;
    target: Hex;
    valueWei: string | bigint;
    data?: Hex;
    nonce: string | bigint;
    signature: Hex;
    publicKey: Hex;
    privateKey: Hex;
    salt?: Hex;
    nativeTransactionNonce?: string | bigint;
    gas?: string | bigint;
  },
  config: MinervaSdkConfig = {},
): Promise<MinervaPQTransferReceipt> {
  const accountAddress = normalizeAddress(args.accountAddress, "accountAddress");
  const target = normalizeAddress(args.target, "target");
  const valueWei = BigInt(args.valueWei);
  const data = assertHexBytes(args.data ?? "0x", "data");
  const callData = encodeFunctionData({
    abi: minervaAccountAbi,
    functionName: "executePQ",
    args: [target, valueWei, data, BigInt(args.nonce), assertHexBytes(args.signature, "signature")],
  });
  const { receipt, policyVersion } = await sendNativeAccountCall({
    accountAddress,
    callData,
    publicKey: assertHexBytes(args.publicKey, "publicKey"),
    privateKey: args.privateKey,
    salt: assertHexBytes(args.salt ?? MINERVA_ZERO_HASH, "salt", 32),
    nativeTransactionNonce: args.nativeTransactionNonce,
    gas: args.gas,
    config,
  });
  return {
    ok: receipt.ok,
    accountAddress,
    target,
    valueWei: valueWei.toString(),
    data,
    nonce: args.nonce.toString(),
    transactionHash: receipt.transactionHash,
    blockNumber: receipt.blockNumber ?? "0",
    status: receipt.status,
    signerMode: receipt.signerMode,
    rawTransactionType: receipt.rawTransactionType,
    policyVersion: String(policyVersion),
  };
}

export async function readMinervaPQRotateAuthorization(
  args: { accountAddress: Hex; newPublicKey: Hex },
  config: MinervaSdkConfig = {},
): Promise<MinervaPQRotationAuthorization> {
  const client = clientForSdkConfig(config);
  const accountAddress = normalizeAddress(args.accountAddress, "accountAddress");
  const newPublicKey = assertHexBytes(args.newPublicKey, "newPublicKey");
  const nonce = await readMinervaAccountContract<bigint>(client, accountAddress, "nonce");
  const message = await readMinervaAccountContract<Hex>(client, accountAddress, "rotateMessage", [nonce, newPublicKey]);
  return { accountAddress, newPublicKey, nonce: nonce.toString(), message };
}

export async function rotateMinervaPQKey(
  args: {
    accountAddress: Hex;
    newPublicKey: Hex;
    nonce: string | bigint;
    signature: Hex;
    publicKey: Hex;
    privateKey: Hex;
    salt?: Hex;
    nativeTransactionNonce?: string | bigint;
    gas?: string | bigint;
  },
  config: MinervaSdkConfig = {},
): Promise<MinervaPQRotationReceipt> {
  const accountAddress = normalizeAddress(args.accountAddress, "accountAddress");
  const newPublicKey = assertHexBytes(args.newPublicKey, "newPublicKey");
  const callData = encodeFunctionData({
    abi: minervaAccountAbi,
    functionName: "rotatePQKey",
    args: [newPublicKey, BigInt(args.nonce), assertHexBytes(args.signature, "signature")],
  });
  const { receipt, policyVersion } = await sendNativeAccountCall({
    accountAddress,
    callData,
    publicKey: assertHexBytes(args.publicKey, "publicKey"),
    privateKey: args.privateKey,
    salt: assertHexBytes(args.salt ?? MINERVA_ZERO_HASH, "salt", 32),
    nativeTransactionNonce: args.nativeTransactionNonce,
    gas: args.gas,
    config,
  });
  return {
    ok: receipt.ok,
    accountAddress,
    newPublicKey,
    newPublicKeyCommitment: keccak256(newPublicKey),
    nonce: args.nonce.toString(),
    transactionHash: receipt.transactionHash,
    blockNumber: receipt.blockNumber ?? "0",
    status: receipt.status,
    signerMode: receipt.signerMode,
    rawTransactionType: receipt.rawTransactionType,
    policyVersion: String(policyVersion),
  };
}

// --------------------------------------------------------------- device keys

/** Scope of a device key as enforced by MinervaAccount.executeNative. */
export interface MinervaDeviceScopeInput {
  /** Allowed targets; empty means any target except the protected ones (the account, the registries). */
  targets?: readonly Hex[];
  /** Value the key may spend per window (or in total when windowSeconds is 0). */
  valueLimitWei: string | bigint;
  /** Rolling window in seconds; 0 makes valueLimitWei a lifetime cap. */
  windowSeconds?: string | bigint;
  /** Unix expiry in seconds; 0 means no expiry. */
  expiry?: string | bigint;
}

/** MinervaDeviceScopeInput with every field resolved. */
export interface MinervaDeviceScopeNormalized {
  targets: Hex[];
  valueLimitWei: bigint;
  windowSeconds: bigint;
  expiry: bigint;
}

export interface MinervaDeviceScope {
  enrolled: boolean;
  active: boolean;
  anyTarget: boolean;
  expiry: string;
  windowSeconds: string;
  windowStart: string;
  valueLimitWei: string;
  spentWei: string;
}

export interface MinervaDeviceKeyState {
  accountAddress: Hex;
  commitment: Hex;
  /** Registry record the node enforces (minerva_getDeviceKey). */
  exists: boolean;
  active: boolean;
  enrolledVersion: string;
  /** Account policy version a device transaction must carry. */
  policyVersion: string;
  /** Scope held by the account contract. */
  scope: MinervaDeviceScope;
}

export interface MinervaPQEnrollAuthorization {
  accountAddress: Hex;
  devicePublicKey: Hex;
  commitment: Hex;
  scope: MinervaDeviceScopeNormalized;
  nonce: string;
  message: Hex;
}

export interface MinervaPQRevokeAuthorization {
  accountAddress: Hex;
  commitment: Hex;
  nonce: string;
  message: Hex;
}

export interface MinervaDeviceKeyReceipt extends MinervaPQRawSubmitReceipt {
  accountAddress: Hex;
  commitment: Hex;
  policyVersion: string;
}

function normalizeScope(scope: MinervaDeviceScopeInput): MinervaDeviceScopeNormalized {
  return {
    targets: (scope.targets ?? []).map((target) => normalizeAddress(target, "target")),
    valueLimitWei: BigInt(scope.valueLimitWei),
    windowSeconds: BigInt(scope.windowSeconds ?? 0),
    expiry: BigInt(scope.expiry ?? 0),
  };
}

/** Registry record plus account scope of a device key (by public key or commitment). */
export async function readMinervaDeviceKey(
  args: { accountAddress: Hex; devicePublicKey?: Hex; commitment?: Hex },
  config: MinervaSdkConfig = {},
): Promise<MinervaDeviceKeyState> {
  const client = clientForSdkConfig(config);
  const accountAddress = normalizeAddress(args.accountAddress, "accountAddress");
  if (!args.devicePublicKey && !args.commitment) {
    throw new MinervaSdkError("VALIDATION_ERROR", "devicePublicKey or commitment is required");
  }
  const commitment = args.commitment
    ? assertHexBytes(args.commitment, "commitment", 32)
    : controlCommitment(assertHexBytes(args.devicePublicKey as Hex, "devicePublicKey"));
  const record = await client.getDeviceKey(accountAddress, commitment);
  const scope = await readMinervaAccountContract<readonly [boolean, boolean, boolean, bigint, bigint, bigint, bigint, bigint]>(
    client,
    accountAddress,
    "deviceScopes",
    [commitment],
  );
  return {
    accountAddress,
    commitment,
    exists: record.exists,
    active: record.active,
    enrolledVersion: String(Number(record.enrolledVersion)),
    policyVersion: String(Number(record.policyVersion)),
    scope: {
      enrolled: scope[0],
      active: scope[1],
      anyTarget: scope[2],
      expiry: scope[3].toString(),
      windowSeconds: scope[4].toString(),
      windowStart: scope[5].toString(),
      valueLimitWei: scope[6].toString(),
      spentWei: scope[7].toString(),
    },
  };
}

/** Message the control key must sign (MINERVA_ACCOUNT_V1 context) to enrol a device key. */
export async function readMinervaPQEnrollAuthorization(
  args: { accountAddress: Hex; devicePublicKey: Hex; scope: MinervaDeviceScopeInput },
  config: MinervaSdkConfig = {},
): Promise<MinervaPQEnrollAuthorization> {
  const client = clientForSdkConfig(config);
  const accountAddress = normalizeAddress(args.accountAddress, "accountAddress");
  const devicePublicKey = assertHexBytes(args.devicePublicKey, "devicePublicKey");
  const scope = normalizeScope(args.scope);
  const nonce = await readMinervaAccountContract<bigint>(client, accountAddress, "nonce");
  const message = await readMinervaAccountContract<Hex>(client, accountAddress, "enrollMessage", [
    nonce,
    devicePublicKey,
    scope.targets,
    scope.valueLimitWei,
    scope.windowSeconds,
    scope.expiry,
  ]);
  return { accountAddress, devicePublicKey, commitment: controlCommitment(devicePublicKey), scope, nonce: nonce.toString(), message };
}

/** Enrols a device key: control-key authorization inside, control-key native envelope outside. */
export async function enrollMinervaDeviceKey(
  args: {
    accountAddress: Hex;
    devicePublicKey: Hex;
    scope: MinervaDeviceScopeInput;
    nonce: string | bigint;
    signature: Hex;
    publicKey: Hex;
    privateKey: Hex;
    salt?: Hex;
    nativeTransactionNonce?: string | bigint;
    gas?: string | bigint;
  },
  config: MinervaSdkConfig = {},
): Promise<MinervaDeviceKeyReceipt> {
  const accountAddress = normalizeAddress(args.accountAddress, "accountAddress");
  const devicePublicKey = assertHexBytes(args.devicePublicKey, "devicePublicKey");
  const scope = normalizeScope(args.scope);
  const callData = encodeFunctionData({
    abi: minervaAccountAbi,
    functionName: "enrollDeviceKey",
    args: [
      devicePublicKey,
      scope.targets,
      scope.valueLimitWei,
      scope.windowSeconds,
      scope.expiry,
      BigInt(args.nonce),
      assertHexBytes(args.signature, "signature"),
    ],
  });
  const { receipt, policyVersion } = await sendNativeAccountCall({
    accountAddress,
    callData,
    publicKey: assertHexBytes(args.publicKey, "publicKey"),
    privateKey: args.privateKey,
    salt: assertHexBytes(args.salt ?? MINERVA_ZERO_HASH, "salt", 32),
    nativeTransactionNonce: args.nativeTransactionNonce,
    gas: args.gas,
    config,
  });
  return { ...receipt, accountAddress, commitment: controlCommitment(devicePublicKey), policyVersion: String(policyVersion) };
}

/** Message the control key must sign to revoke a device key (final: the commitment cannot be re-enrolled). */
export async function readMinervaPQRevokeAuthorization(
  args: { accountAddress: Hex; commitment: Hex },
  config: MinervaSdkConfig = {},
): Promise<MinervaPQRevokeAuthorization> {
  const client = clientForSdkConfig(config);
  const accountAddress = normalizeAddress(args.accountAddress, "accountAddress");
  const commitment = assertHexBytes(args.commitment, "commitment", 32);
  const nonce = await readMinervaAccountContract<bigint>(client, accountAddress, "nonce");
  const message = await readMinervaAccountContract<Hex>(client, accountAddress, "revokeMessage", [nonce, commitment]);
  return { accountAddress, commitment, nonce: nonce.toString(), message };
}

export async function revokeMinervaDeviceKey(
  args: {
    accountAddress: Hex;
    commitment: Hex;
    nonce: string | bigint;
    signature: Hex;
    publicKey: Hex;
    privateKey: Hex;
    salt?: Hex;
    nativeTransactionNonce?: string | bigint;
    gas?: string | bigint;
  },
  config: MinervaSdkConfig = {},
): Promise<MinervaDeviceKeyReceipt> {
  const accountAddress = normalizeAddress(args.accountAddress, "accountAddress");
  const commitment = assertHexBytes(args.commitment, "commitment", 32);
  const callData = encodeFunctionData({
    abi: minervaAccountAbi,
    functionName: "revokeDeviceKey",
    args: [commitment, BigInt(args.nonce), assertHexBytes(args.signature, "signature")],
  });
  const { receipt, policyVersion } = await sendNativeAccountCall({
    accountAddress,
    callData,
    publicKey: assertHexBytes(args.publicKey, "publicKey"),
    privateKey: args.privateKey,
    salt: assertHexBytes(args.salt ?? MINERVA_ZERO_HASH, "salt", 32),
    nativeTransactionNonce: args.nativeTransactionNonce,
    gas: args.gas,
    config,
  });
  return { ...receipt, accountAddress, commitment, policyVersion: String(policyVersion) };
}

export interface MinervaDeviceCallReceipt extends MinervaPQRawSubmitReceipt {
  accountAddress: Hex;
  signerCommitment: Hex;
  target: Hex;
  valueWei: string;
  data: Hex;
  policyVersion: string;
}

/**
 * Executes through `executeNative` on the native path. Works for a device key (bound by its
 * scope) and for the control key (unrestricted). The native envelope is the only signature:
 * no inner authorization and no contract nonce.
 */
export async function sendMinervaNativeCall(
  args: {
    accountAddress: Hex;
    target: Hex;
    valueWei: string | bigint;
    data?: Hex;
    publicKey: Hex;
    privateKey: Hex;
    salt?: Hex;
    nativeTransactionNonce?: string | bigint;
    gas?: string | bigint;
  },
  config: MinervaSdkConfig = {},
): Promise<MinervaDeviceCallReceipt> {
  const accountAddress = normalizeAddress(args.accountAddress, "accountAddress");
  const target = normalizeAddress(args.target, "target");
  const valueWei = BigInt(args.valueWei);
  const data = assertHexBytes(args.data ?? "0x", "data");
  const publicKey = assertHexBytes(args.publicKey, "publicKey");
  const callData = encodeFunctionData({ abi: minervaAccountAbi, functionName: "executeNative", args: [target, valueWei, data] });
  const { receipt, policyVersion } = await sendNativeAccountCall({
    accountAddress,
    callData,
    publicKey,
    privateKey: args.privateKey,
    salt: assertHexBytes(args.salt ?? MINERVA_ZERO_HASH, "salt", 32),
    nativeTransactionNonce: args.nativeTransactionNonce,
    gas: args.gas ?? "400000",
    config,
  });
  return {
    ...receipt,
    accountAddress,
    signerCommitment: controlCommitment(publicKey),
    target,
    valueWei: valueWei.toString(),
    data,
    policyVersion: String(policyVersion),
  };
}

/** @deprecated name kept for symmetry with the device-key vocabulary; use sendMinervaNativeCall. */
export const sendMinervaDeviceCall = sendMinervaNativeCall;

// ---------------------------------------------------------------- simulation

export async function simulateMinervaTransfer(request: MinervaSimulationRequest, config: MinervaSdkConfig = {}): Promise<MinervaSimulationResult> {
  const client = clientForSdkConfig(config);
  const from = normalizeAddress(request.from, "from");
  const to = normalizeAddress(request.to, "to");
  const callObject = { from, to, value: quantityToHexString(request.valueWei), data: request.data ?? ("0x" as Hex) };
  const senderBalanceBeforeWei = await client.getBalance(from);
  let willSucceed = true;
  let revertReason: string | undefined;
  let gasEstimate: bigint | undefined;
  try {
    gasEstimate = await client.estimateGas(callObject);
  } catch (error) {
    willSucceed = false;
    revertReason = errorMessage(error);
  }
  if (willSucceed) {
    try {
      await client.call(callObject, "latest");
    } catch (error) {
      willSucceed = false;
      revertReason = errorMessage(error);
    }
  }
  const gasPriceWei = decodeHexQuantity(await optional(() => client.request<Hex>("eth_gasPrice", [])));
  const maxFeeWei = gasEstimate !== undefined && gasPriceWei !== undefined ? gasEstimate * gasPriceWei : undefined;
  const totalOutWei = request.valueWei + (maxFeeWei ?? 0n);
  const senderBalanceAfterWei = senderBalanceBeforeWei - totalOutWei;
  return {
    willSucceed,
    revertReason,
    gasEstimate,
    gasPriceWei,
    maxFeeWei,
    totalOutWei,
    senderBalanceBeforeWei,
    senderBalanceAfterWei,
    insufficientFunds: senderBalanceAfterWei < 0n,
  };
}

// ------------------------------------------------------------ message proofs

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`)
    .join(",")}}`;
}

function messagePayloadHex(message: unknown): Hex {
  if (message instanceof Uint8Array) {
    return `0x${Array.from(message, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
  }
  if (typeof message === "string" && /^0x[0-9a-fA-F]*$/.test(message)) return normalizeHexValue(message as Hex, "message");
  if (typeof message === "string") return stringToHex(message);
  return stringToHex(stableStringify(message));
}

export function hashMinervaMessage(args: MinervaMessageHashRequest): Hex {
  const chainId = Number(args.chainId ?? minervaDevnet.chainId);
  if (!Number.isSafeInteger(chainId) || chainId <= 0) throw new Error("chainId must be a positive safe integer");
  const address = normalizeAddress(args.address);
  const kind = args.kind ?? "message";
  const payloadHash = keccak256(messagePayloadHex(args.message));
  return keccak256(stringToHex(stableStringify({ domain: MINERVA_MESSAGE_CONTEXT, chainId, address, kind, payloadHash })));
}

export function signMinervaMessage(args: MinervaMessageSignRequest): MinervaMessageProof {
  const salt = assertHexBytes(args.factorySalt ?? MINERVA_ZERO_HASH, "factorySalt", 32);
  const publicKey = assertHexBytes(args.pqPublicKey, "pqPublicKey");
  const address = args.address ? normalizeAddress(args.address) : deriveMinervaPQAccountAddress(publicKey, salt);
  const chainId = Number(args.chainId ?? minervaDevnet.chainId);
  const kind = args.kind ?? "message";
  const messageHash = hashMinervaMessage({ address, chainId, message: args.message, kind });
  return {
    address,
    chainId,
    algorithm: "ML-DSA-65",
    publicKey,
    publicKeyCommitment: keccak256(publicKey),
    keyVersion: String(args.keyVersion ?? "1"),
    kind,
    messageHash,
    signature: signMLDSA65(messageHash, args.pqPrivateKey, { context: MINERVA_MESSAGE_CONTEXT }),
  };
}

export function signMinervaTypedData(args: MinervaMessageSignRequest): MinervaMessageProof {
  return signMinervaMessage({ ...args, kind: "typedData" });
}

export function verifyMinervaMessageProof(proof: MinervaMessageProof, message: unknown): boolean {
  if (!proof.publicKey) return false;
  const publicKey = assertHexBytes(proof.publicKey, "publicKey");
  if (keccak256(publicKey) !== proof.publicKeyCommitment) return false;
  const messageHash = hashMinervaMessage({ address: proof.address, chainId: proof.chainId, message, kind: proof.kind });
  if (messageHash !== proof.messageHash) return false;
  return verifyMLDSA65(proof.signature, proof.messageHash, publicKey, { context: MINERVA_MESSAGE_CONTEXT });
}

// -------------------------------------------------------------- verification

export async function verifyMinervaNetwork(config: MinervaSdkConfig = {}): Promise<MinervaNetworkVerification> {
  const network = resolveNetworkConfig(config);
  const client = clientForSdkConfig(config);
  const checks: MinervaNetworkVerificationCheck[] = [];
  let chainId: number | undefined;
  try {
    chainId = await client.getChainId();
    checks.push({ id: "chain-id", ok: chainId === network.chainId, expected: network.chainId, actual: chainId });
  } catch (error) {
    checks.push({ id: "chain-id", ok: false, expected: network.chainId, error: errorMessage(error) });
  }
  for (const [id, expected] of Object.entries(network.contracts)) {
    const ok = typeof expected === "string" && /^0x[0-9a-fA-F]{40}$/.test(expected);
    checks.push({ id: `contract-${id}`, ok, expected, actual: expected });
  }
  checks.push({ id: "rpc-url", ok: Boolean(client.rpcUrl), expected: defaultMinervaRpcUrl(network), actual: client.rpcUrl });
  let explorerUrl = "";
  let indexerUrl = "";
  try {
    explorerUrl = explorerUrlForSdkConfig(config);
    indexerUrl = defaultMinervaIndexerUrl(config);
    checks.push({ id: "explorer-url", ok: Boolean(explorerUrl), actual: explorerUrl });
    checks.push({ id: "indexer-url", ok: Boolean(indexerUrl), actual: indexerUrl });
  } catch (error) {
    checks.push({ id: "explorer-url", ok: false, error: errorMessage(error) });
  }
  return { ok: checks.every((check) => check.ok), chainId, rpcUrl: client.rpcUrl, explorerUrl, indexerUrl, contracts: network.contracts, checks };
}
