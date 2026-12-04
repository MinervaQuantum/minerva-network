export type Hex = `0x${string}`;

export interface NativeCurrency {
  name: string;
  symbol: string;
  decimals: number;
}

export interface MinervaContracts {
  mldsa65Precompile: Hex;
  /** MINERVA_TX_CONTEXT (0x...4D01). */
  txContextPrecompile?: Hex;
  accountFactory?: Hex;
  securityModeRegistry?: Hex;
  accountReadinessRegistry?: Hex;
  accountControlRegistry?: Hex;
  /** MinervaMigrationReserve (0x...0205). */
  migrationReserve?: Hex;
}

export interface MinervaNetworkConfig {
  name: string;
  shortName: string;
  chainId: number;
  networkId: number;
  rpcUrls: string[];
  blockExplorerUrls: string[];
  faucetUrls: string[];
  nativeCurrency: NativeCurrency;
  targetBlockTimeSeconds: number;
  gasLimit: number;
  contracts: MinervaContracts;
}

export interface MinervaControlSurface {
  id: string;
  label: string;
  environmentVariable?: string;
  signerMode: "Legacy EOA / Compatibility Mode" | "PQ Native" | "Future PQ Policy";
  devnetOnly: boolean;
  protocolAdminAuthority: boolean;
  currentUse: string;
  productionGate: string;
}

/** ML-DSA-65 verify precompile. Minerva reserves 0x...4D00-0x...4DFF; 0x...0100 is left to RIP-7212 / EIP-7951. */
export const MINERVA_MLDSA65_PRECOMPILE =
  "0x0000000000000000000000000000000000004D00" as const;
/** MINERVA_TX_CONTEXT: returns the native envelope's authorization (account, key commitment, algorithm, policy version, salt). */
export const MINERVA_TX_CONTEXT_PRECOMPILE =
  "0x0000000000000000000000000000000000004D01" as const;
export const MINERVA_SECURITY_MODE_REGISTRY =
  "0x0000000000000000000000000000000000000201" as const;
export const MINERVA_ACCOUNT_READINESS_REGISTRY =
  "0x0000000000000000000000000000000000000202" as const;
export const MINERVA_ACCOUNT_FACTORY =
  "0x0000000000000000000000000000000000000203" as const;
/** Node-readable account control records (commitment, algorithm, policyVersion). */
export const MINERVA_ACCOUNT_CONTROL_REGISTRY =
  "0x0000000000000000000000000000000000000204" as const;
/** MinervaMigrationReserve: the migration allocation with its one-way claim path. */
export const MINERVA_MIGRATION_RESERVE =
  "0x0000000000000000000000000000000000000205" as const;

/** Minerva testnet (77138) public endpoints: one host, routed by path (nginx in front of the node, faucet and PQ relayer). */
export const MINERVA_TESTNET_RPC_URL = "https://testnet.minervachain.org/rpc" as const;
export const MINERVA_TESTNET_FAUCET_URL = "https://testnet.minervachain.org" as const;
export const MINERVA_TESTNET_PQ_RELAYER_URL = "https://testnet.minervachain.org" as const;
export const MINERVA_TESTNET_EXPLORER_URL = "https://testnet.minervachain.org/explorer" as const;
export const MINERVA_TESTNET_SECONDARY_RPC_URL = MINERVA_TESTNET_RPC_URL;
export const MINERVA_TESTNET_SECONDARY_EXPLORER_URL = MINERVA_TESTNET_EXPLORER_URL;
export const MINERVA_TESTNET_SECONDARY_FAUCET_URL = MINERVA_TESTNET_FAUCET_URL;

/** Minerva mainnet (77139) public endpoints, live since 2026-12-04: one host per path, no faucet. */
export const MINERVA_MAINNET_RPC_URL = "https://mainnet.minervachain.org/rpc" as const;
export const MINERVA_MAINNET_PQ_RELAYER_URL = "https://mainnet.minervachain.org" as const;
export const MINERVA_MAINNET_EXPLORER_URL = "https://mainnet.minervachain.org/explorer" as const;
export const MINERVA_MAINNET_INDEXER_URL = "https://mainnet.minervachain.org/api/indexer" as const;
export const MINERVA_MAINNET_GENESIS_HASH = "0xc6c1ed201cf79b13116217843a4711628f02d58bedfa4100a7fb3b4385f7dd07" as const;

export const minervaSystemContracts = {
  mldsa65Precompile: MINERVA_MLDSA65_PRECOMPILE,
  txContextPrecompile: MINERVA_TX_CONTEXT_PRECOMPILE,
  securityModeRegistry: MINERVA_SECURITY_MODE_REGISTRY,
  accountReadinessRegistry: MINERVA_ACCOUNT_READINESS_REGISTRY,
  accountFactory: MINERVA_ACCOUNT_FACTORY,
  accountControlRegistry: MINERVA_ACCOUNT_CONTROL_REGISTRY,
  migrationReserve: MINERVA_MIGRATION_RESERVE,
} as const satisfies MinervaContracts;

/**
 * @deprecated Devnet-only deterministic compatibility keys for local tooling.
 * Do not use these keys on public testnet, mainnet, production services, or
 * any user-facing wallet flow.
 */
export const MINERVA_DEVNET_COMPAT_PRIVATE_KEYS = [
  {
    label: "devnet account 0",
    address: "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266",
    privateKey: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  },
  {
    label: "devnet account 1",
    address: "0x70997970c51812dc3a010c7d01b50e0d17dc79c8",
    privateKey: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  },
  {
    label: "devnet account 2",
    address: "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc",
    privateKey: "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  },
] as const;

/**
 * @deprecated Devnet-only deterministic compatibility key for local tooling.
 */
export const MINERVA_DEVNET_COMPAT_PRIVATE_KEY =
  MINERVA_DEVNET_COMPAT_PRIVATE_KEYS[0].privateKey;
/**
 * @deprecated Devnet-only deterministic compatibility key for local tooling.
 */
export const MINERVA_DEVNET_DEPLOYER_PRIVATE_KEY =
  MINERVA_DEVNET_COMPAT_PRIVATE_KEYS[0].privateKey;
/**
 * @deprecated Devnet-only deterministic compatibility key for local tooling.
 */
export const MINERVA_DEVNET_FAUCET_PRIVATE_KEY =
  MINERVA_DEVNET_COMPAT_PRIVATE_KEYS[1].privateKey;
/**
 * @deprecated Devnet-only deterministic compatibility key for local tooling.
 */
export const MINERVA_DEVNET_RELAYER_PRIVATE_KEY =
  MINERVA_DEVNET_COMPAT_PRIVATE_KEYS[2].privateKey;

export const minervaAdminControlSurfaces: MinervaControlSurface[] = [
  {
    id: "genesis-system-contract-installer",
    label: "Genesis system contract installer",
    signerMode: "PQ Native",
    devnetOnly: true,
    protocolAdminAuthority: false,
    currentUse: "Installs registries and the deterministic MinervaAccountFactory into genesis at canonical system addresses; no EOA deployer key exists.",
    productionGate: "Production genesis must include the same canonical contracts or a stricter PQ-controlled launch ceremony with no retained EOA admin authority.",
  },
  {
    id: "pq-native-faucet-treasury",
    label: "PQ native faucet treasury",
    environmentVariable: "MINERVA_FAUCET_PQ_SEED",
    signerMode: "PQ Native",
    devnetOnly: true,
    protocolAdminAuthority: false,
    currentUse: "Signs bounded devnet MRV faucet grants as native MinervaPQTxV1 transfers from the genesis-funded ML-DSA account.",
    productionGate: "Any public faucet treasury seed must live in a hardened signer, Minerva Account, or stricter PQ policy.",
  },
  {
    id: "pq-native-submit-gateway",
    label: "PQ raw transaction submit gateway",
    signerMode: "PQ Native",
    devnetOnly: true,
    protocolAdminAuthority: false,
    currentUse: "Submits wallet-signed MinervaPQTxV1 raw bytes and holds no EOA gas-payer key.",
    productionGate: "Production submitters must remain submission-only and must not hold protocol/admin authority or account-control keys.",
  },
  {
    id: "protocol-admin",
    label: "Protocol/admin authority",
    signerMode: "Future PQ Policy",
    devnetOnly: false,
    protocolAdminAuthority: true,
    currentUse: "No privileged production admin control is deployed in the first milestone contracts.",
    productionGate: "Any future treasury, upgrade, bridge, governance, or emergency control must be a Minerva Account or stricter PQ policy.",
  },
  {
    id: "pq-admin-simulator",
    label: "PQ admin simulator",
    signerMode: "PQ Native",
    devnetOnly: true,
    protocolAdminAuthority: false,
    currentUse: "MinervaAdminVault proves treasury, faucet hot-wallet top-up, and policy actions can be gated to a Minerva Account.",
    productionGate: "Simulator coverage must be replaced by a full inventory of production treasury, upgrade, bridge, governance, and emergency controls.",
  },
  {
    id: "pq-faucet-treasury-topup",
    label: "PQ faucet treasury top-up",
    signerMode: "PQ Native",
    devnetOnly: true,
    protocolAdminAuthority: false,
    currentUse: "Devnet faucet grants are native PQ transactions from the deterministic ML-DSA faucet treasury.",
    productionGate: "Production faucet treasuries must be bounded and controlled only by Minerva Account control or stricter PQ policy.",
  },
];

export const minervaDevnet: MinervaNetworkConfig = {
  name: "Minerva Devnet",
  shortName: "minerva-devnet",
  chainId: 77137,
  networkId: 77137,
  rpcUrls: ["http://127.0.0.1:18545/rpc", "http://127.0.0.1:8545"],
  blockExplorerUrls: ["http://127.0.0.1:18547"],
  faucetUrls: ["http://127.0.0.1:18546"],
  nativeCurrency: {
    name: "Minerva",
    symbol: "MRV",
    decimals: 18,
  },
  targetBlockTimeSeconds: 12,
  gasLimit: 30_000_000,
  contracts: {
    ...minervaSystemContracts,
  },
};

export const minervaTestnet: MinervaNetworkConfig = {
  ...minervaDevnet,
  name: "Minerva Testnet",
  shortName: "minerva-testnet",
  chainId: 77138,
  networkId: 77138,
  rpcUrls: [MINERVA_TESTNET_RPC_URL],
  blockExplorerUrls: [MINERVA_TESTNET_EXPLORER_URL],
  faucetUrls: [MINERVA_TESTNET_FAUCET_URL],
};

export const minervaMainnet: MinervaNetworkConfig = {
  ...minervaDevnet,
  name: "Minerva",
  shortName: "minerva",
  chainId: 77139,
  networkId: 77139,
  rpcUrls: [MINERVA_MAINNET_RPC_URL],
  blockExplorerUrls: [MINERVA_MAINNET_EXPLORER_URL],
  faucetUrls: [],
};

export const minervaNetworks = {
  "minerva-devnet": minervaDevnet,
  "minerva-testnet": minervaTestnet,
  "minerva-mainnet": minervaMainnet,
  /** Short profile names accepted by MINERVA_NETWORK. */
  devnet: minervaDevnet,
  testnet: minervaTestnet,
  mainnet: minervaMainnet,
} as const;

export type MinervaNetworkName = keyof typeof minervaNetworks;

export function getMinervaNetwork(name: MinervaNetworkName): MinervaNetworkConfig {
  return minervaNetworks[name];
}

export function getMinervaNetworkName(value: string | undefined = process.env.MINERVA_NETWORK ?? process.env.MINERVA_NETWORK_PROFILE): MinervaNetworkName {
  const normalized = (value ?? "minerva-devnet").toLowerCase();
  if (Object.hasOwn(minervaNetworks, normalized)) return normalized as MinervaNetworkName;
  throw new Error(`unsupported network "${value}". Use ${Object.keys(minervaNetworks).join(", ")}.`);
}

export function getConfiguredMinervaNetwork(value?: string): MinervaNetworkConfig {
  return getMinervaNetwork(getMinervaNetworkName(value));
}

export function defaultMinervaRpcUrl(config: MinervaNetworkConfig): string {
  const rpcUrl = config.rpcUrls[0];
  if (rpcUrl) return rpcUrl;
  if (config.chainId === minervaDevnet.chainId) return "http://127.0.0.1:8545";
  throw new Error(
    `no default Minerva RPC URL configured for ${config.name} (${config.chainId}); pass rpcUrl explicitly`,
  );
}

export function defaultMinervaExecutionRpcUrl(config: MinervaNetworkConfig): string {
  const rpcUrl = config.rpcUrls.find((url) => !url.endsWith("/rpc")) ?? config.rpcUrls[0];
  if (rpcUrl) return rpcUrl;
  if (config.chainId === minervaDevnet.chainId) return "http://127.0.0.1:8545";
  throw new Error(
    `no default Minerva execution RPC URL configured for ${config.name} (${config.chainId}); pass rpcUrl explicitly`,
  );
}

export function getMinervaNetworkByChainId(chainId: number): MinervaNetworkConfig | undefined {
  return Object.values(minervaNetworks).find((network) => network.chainId === chainId);
}

export function isKnownDevnetCompatibilityKey(privateKey: string | undefined): boolean {
  if (!privateKey) return false;
  const normalized = privateKey.toLowerCase();
  return MINERVA_DEVNET_COMPAT_PRIVATE_KEYS.some((key) => key.privateKey.toLowerCase() === normalized);
}

export function isLocalRpcUrl(rpcUrl: string): boolean {
  try {
    const parsed = new URL(rpcUrl);
    return ["127.0.0.1", "localhost", "0.0.0.0", "::1", "[::1]"].includes(parsed.hostname);
  } catch {
    return false;
  }
}

export function assertDevnetCompatibilityKey(params: {
  serviceName: string;
  envVar: string;
  configuredPrivateKey: string | undefined;
  defaultPrivateKey: string;
  rpcUrl: string;
  networkName?: MinervaNetworkName;
}) {
  const privateKey = params.configuredPrivateKey ?? params.defaultPrivateKey;
  const networkName = params.networkName ?? "minerva-devnet";
  const isDevnet = networkName === "devnet" || networkName === "minerva-devnet";
  if (isKnownDevnetCompatibilityKey(privateKey) && !isDevnet) {
    throw new Error(
      `${params.serviceName} refusing known deterministic devnet key from ${params.envVar} on ${networkName}. Use a ${networkName} key and keep protocol/admin authority behind PQ control.`,
    );
  }
  if (isKnownDevnetCompatibilityKey(privateKey) && !isLocalRpcUrl(params.rpcUrl)) {
    throw new Error(
      `${params.serviceName} refusing known deterministic devnet key from ${params.envVar} against non-local RPC ${params.rpcUrl}. Use a non-devnet key and keep production protocol/admin authority behind PQ control.`,
    );
  }
}

export function walletAddEthereumChainParams(config: MinervaNetworkConfig) {
  return {
    chainId: `0x${config.chainId.toString(16)}`,
    chainName: config.name,
    nativeCurrency: config.nativeCurrency,
    rpcUrls: config.rpcUrls,
    blockExplorerUrls: config.blockExplorerUrls,
  };
}
