import path from "node:path";
import {
  MINERVA_ACCOUNT_CONTROL_REGISTRY,
  MINERVA_ACCOUNT_FACTORY,
  MINERVA_ACCOUNT_READINESS_REGISTRY,
  MINERVA_MIGRATION_RESERVE,
  MINERVA_MLDSA65_PRECOMPILE,
  MINERVA_SECURITY_MODE_REGISTRY,
  MINERVA_TX_CONTEXT_PRECOMPILE,
  defaultMinervaExecutionRpcUrl,
  getConfiguredMinervaNetwork,
  getMinervaNetworkName,
} from "@minervaquantum/chain-config";

export const networkName = getMinervaNetworkName();
export const network = getConfiguredMinervaNetwork(networkName);

const dataDir =
  process.env.MINERVA_INDEXER_DATA_DIR ?? new URL(`../../../data/indexer/${networkName}`, import.meta.url).pathname;
const proofBundleProfile =
  networkName === "minerva-mainnet" || networkName === "mainnet" ? "mainnet" : networkName.replace(/^minerva-/, "");

export const config = {
  networkName,
  chainId: network.chainId,
  rpcUrl: process.env.MINERVA_RPC_URL ?? defaultMinervaExecutionRpcUrl(network),
  port: Number(process.env.MINERVA_INDEXER_PORT ?? 18549),
  pollMs: Number(process.env.MINERVA_INDEXER_POLL_MS ?? 4000),
  /** Blocks fetched per JSON-RPC batch during catch-up. */
  batchBlocks: Math.max(1, Number(process.env.MINERVA_INDEXER_BATCH_BLOCKS ?? 64)),
  /** How many recent blocks are re-checked for a reorg on every poll. */
  reorgDepth: Math.max(1, Number(process.env.MINERVA_INDEXER_REORG_DEPTH ?? 12)),
  dataDir,
  dbFile: path.join(dataDir, "index.sqlite"),
  /** Legacy JSON store of indexer v1; deleted once the SQLite store is populated. */
  legacyStoreFile: path.join(dataDir, "index.json"),
  solcCacheDir: process.env.MINERVA_INDEXER_SOLC_CACHE ?? path.join(dataDir, "solc"),
  verificationEnabled: process.env.MINERVA_INDEXER_VERIFY !== "0",
  faucetAddress: (process.env.MINERVA_FAUCET_ADDRESS ?? "0x587292b9914d42fb8708ba2108e846609ba23d89").toLowerCase(),
  /** Public base URL of this service, used in proof bundles and docs. */
  publicUrl: process.env.MINERVA_INDEXER_PUBLIC_URL ?? "",
  explorerUrl: process.env.MINERVA_EXPLORER_PUBLIC_URL ?? "",
  proofBundleVersion: `minerva-${proofBundleProfile}-proof-v1`,
  exactClaim: "Breaking ECDSA/secp256k1 alone cannot move default Minerva Account funds or control protocol/admin accounts.",
  compatibilityBoundary:
    "Legacy Ethereum transaction types are disabled when MINERVA_EOA_TXS=0; system contracts are installed at genesis and wallet flows use MinervaPQTxV1.",
  /** Share of the EIP-1559 base fee burned under the Minerva monetary rules (core/minerva.go: 30 % to the miner). */
  baseFeeBurnBps: 7000,
};

export const MINERVA_PQ_TX_TYPE = 0x4d;

/** Well-known addresses, lower-cased. Deployment-specific labels come from MINERVA_INDEXER_LABELS (JSON object). */
export const builtinLabels: Record<string, string> = {
  [MINERVA_MLDSA65_PRECOMPILE.toLowerCase()]: "ML-DSA-65 verify precompile",
  [MINERVA_TX_CONTEXT_PRECOMPILE.toLowerCase()]: "Minerva tx context precompile",
  [MINERVA_SECURITY_MODE_REGISTRY.toLowerCase()]: "SecurityModeRegistry",
  [MINERVA_ACCOUNT_READINESS_REGISTRY.toLowerCase()]: "AccountReadinessRegistry",
  [MINERVA_ACCOUNT_FACTORY.toLowerCase()]: "MinervaAccountFactory",
  [MINERVA_ACCOUNT_CONTROL_REGISTRY.toLowerCase()]: "AccountControlRegistry",
  [MINERVA_MIGRATION_RESERVE.toLowerCase()]: "MinervaMigrationReserve",
  [config.faucetAddress]: "Faucet treasury",
};

const testnetLabels: Record<string, string> = {
  "0xb5dc041b085407a1c477a351cb6550fb7ca09946": "Bridge · MinervaBridgeMessageRegistry",
  "0x926bb1d7bb85f279bfc2650f3b437fbc7fb3b076": "Bridge · MinervaPQGuardianVerifier",
  "0x3fb3777e302e2d9bfea2c70f7bc70fc43ee8682b": "Bridge · MinervaNativeBridgeVault",
  "0xef5a746d7c5b59cf069d289c49aeb47173bb154c": "Bridge · MinervaBridgeGuardianVerifier (retired 2026-12-04)",
  "0xda32fdd8f5c7b867f21fb5743eb06e779afc4abf": "Bridge · MinervaNativeBridgeVault (retired 2026-12-04)",
  "0x7d299e92bbbb91391e76c0be61c199bef8099b05": "Bridge relayer",
  "0xefb69f63b065c268e4784eeaac274f11a9c4ded9": "Bridge admin",
  "0x411f287585f9aeacfa1a03a229662e89b2e5b6f1": "MinervaTestToken (MTT)",
  "0xa3cb144c854317c247611df08b8970792e521956": "MinervaTestCollectible (MTC)",
};

function envLabels(): Record<string, string> {
  const raw = process.env.MINERVA_INDEXER_LABELS;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, string>;
    return Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k.toLowerCase(), String(v)]));
  } catch {
    return {};
  }
}

const mainnetLabels: Record<string, string> = {
  "0x0000000000000000000000000000000000000301": "Bridge · MinervaBridgeMessageRegistry",
  "0x0000000000000000000000000000000000000302": "Bridge · MinervaPQGuardianVerifier",
  "0x0000000000000000000000000000000000000303": "Bridge · MinervaNativeBridgeVault (bridge reserve)",
  "0x1b8b01c78a71139a2796ce34a306304a58cbc613": "Bridge admin",
  "0x5d43f0d008fbcf441145ac547bc8b967247d2fc3": "Bridge relayer",
};

export const labels: Record<string, string> = {
  ...builtinLabels,
  ...(network.chainId === 77138 ? testnetLabels : {}),
  ...(network.chainId === 77139 ? mainnetLabels : {}),
  ...envLabels(),
};

export function labelFor(address: string | null | undefined): string | undefined {
  return address ? labels[address.toLowerCase()] : undefined;
}
