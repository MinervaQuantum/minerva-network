import assert from "node:assert/strict";
import {
  MINERVA_ACCOUNT_CONTROL_REGISTRY,
  MINERVA_ACCOUNT_FACTORY,
  MINERVA_ACCOUNT_READINESS_REGISTRY,
  MINERVA_DEVNET_COMPAT_PRIVATE_KEY,
  MINERVA_DEVNET_DEPLOYER_PRIVATE_KEY,
  MINERVA_DEVNET_FAUCET_PRIVATE_KEY,
  MINERVA_DEVNET_RELAYER_PRIVATE_KEY,
  MINERVA_MIGRATION_RESERVE,
  MINERVA_MLDSA65_PRECOMPILE,
  MINERVA_SECURITY_MODE_REGISTRY,
  MINERVA_TESTNET_FAUCET_URL,
  MINERVA_TESTNET_PQ_RELAYER_URL,
  MINERVA_TESTNET_RPC_URL,
  MINERVA_TX_CONTEXT_PRECOMPILE,
  assertDevnetCompatibilityKey,
  defaultMinervaExecutionRpcUrl,
  defaultMinervaRpcUrl,
  getConfiguredMinervaNetwork,
  getMinervaNetworkName,
  getMinervaNetworkByChainId,
  isKnownDevnetCompatibilityKey,
  isLocalRpcUrl,
  minervaAdminControlSurfaces,
  minervaDevnet,
  minervaMainnet,
  minervaSystemContracts,
  minervaTestnet,
  walletAddEthereumChainParams,
} from "./index.js";

assert.equal(minervaDevnet.chainId, 77137);
assert.equal(minervaTestnet.chainId, 77138);
assert.equal(minervaMainnet.chainId, 77139);
assert.equal(minervaDevnet.nativeCurrency.symbol, "MRV");
assert.equal(minervaDevnet.nativeCurrency.name, "Minerva");
assert.equal(MINERVA_MLDSA65_PRECOMPILE, "0x0000000000000000000000000000000000004D00");
assert.equal(MINERVA_TX_CONTEXT_PRECOMPILE, "0x0000000000000000000000000000000000004D01");
assert.equal(MINERVA_SECURITY_MODE_REGISTRY, "0x0000000000000000000000000000000000000201");
assert.equal(MINERVA_ACCOUNT_READINESS_REGISTRY, "0x0000000000000000000000000000000000000202");
assert.equal(MINERVA_ACCOUNT_FACTORY, "0x0000000000000000000000000000000000000203");
assert.equal(MINERVA_ACCOUNT_CONTROL_REGISTRY, "0x0000000000000000000000000000000000000204");
assert.equal(MINERVA_MIGRATION_RESERVE, "0x0000000000000000000000000000000000000205");
assert.equal(minervaDevnet.contracts.accountFactory, MINERVA_ACCOUNT_FACTORY);
assert.equal(minervaDevnet.contracts.mldsa65Precompile, MINERVA_MLDSA65_PRECOMPILE);
assert.equal(minervaSystemContracts.accountControlRegistry, MINERVA_ACCOUNT_CONTROL_REGISTRY);
assert.equal(getMinervaNetworkByChainId(77137)?.name, "Minerva Devnet");
assert.equal(getMinervaNetworkByChainId(77138)?.name, "Minerva Testnet");
assert.equal(getMinervaNetworkName(undefined), "minerva-devnet");
assert.equal(getMinervaNetworkName("testnet"), "testnet");
assert.equal(getConfiguredMinervaNetwork("testnet").chainId, 77138);
assert.equal(getConfiguredMinervaNetwork("minerva-devnet").chainId, 77137);
assert.equal(defaultMinervaRpcUrl(minervaDevnet), "http://127.0.0.1:18545/rpc");
assert.equal(defaultMinervaExecutionRpcUrl(minervaDevnet), "http://127.0.0.1:8545");
assert.equal(MINERVA_TESTNET_RPC_URL, "https://testnet.minervachain.org/rpc");
assert.equal(MINERVA_TESTNET_FAUCET_URL, "https://testnet.minervachain.org");
assert.equal(MINERVA_TESTNET_PQ_RELAYER_URL, "https://testnet.minervachain.org");
assert.equal(minervaTestnet.rpcUrls[0], MINERVA_TESTNET_RPC_URL);
assert.deepEqual(minervaTestnet.blockExplorerUrls, ["https://testnet.minervachain.org/explorer"]);
assert.equal(minervaTestnet.faucetUrls[0], MINERVA_TESTNET_FAUCET_URL);
assert.equal(defaultMinervaRpcUrl(minervaTestnet), "https://testnet.minervachain.org/rpc");
assert.equal(defaultMinervaExecutionRpcUrl(minervaTestnet), "https://testnet.minervachain.org/rpc");
assert.equal(walletAddEthereumChainParams(minervaTestnet).rpcUrls[0], "https://testnet.minervachain.org/rpc");
assert.equal(defaultMinervaRpcUrl(minervaMainnet), "https://mainnet.minervachain.org/rpc");
assert.equal(defaultMinervaExecutionRpcUrl(minervaMainnet), "https://mainnet.minervachain.org/rpc");
assert.equal(walletAddEthereumChainParams(minervaMainnet).chainId, "0x12d53");
assert.equal(minervaMainnet.faucetUrls.length, 0);
assert.equal(walletAddEthereumChainParams(minervaDevnet).chainId, "0x12d51");
assert.equal(walletAddEthereumChainParams(minervaTestnet).chainId, "0x12d52");
assert.equal(isKnownDevnetCompatibilityKey(MINERVA_DEVNET_COMPAT_PRIVATE_KEY), true);
assert.notEqual(MINERVA_DEVNET_DEPLOYER_PRIVATE_KEY, MINERVA_DEVNET_FAUCET_PRIVATE_KEY);
assert.notEqual(MINERVA_DEVNET_DEPLOYER_PRIVATE_KEY, MINERVA_DEVNET_RELAYER_PRIVATE_KEY);
assert.equal(isKnownDevnetCompatibilityKey(MINERVA_DEVNET_FAUCET_PRIVATE_KEY), true);
assert.equal(isKnownDevnetCompatibilityKey(MINERVA_DEVNET_RELAYER_PRIVATE_KEY), true);
assert.equal(isKnownDevnetCompatibilityKey("0x1234"), false);
assert.equal(isLocalRpcUrl("http://127.0.0.1:8545"), true);
assert.equal(isLocalRpcUrl("https://rpc.minerva.example"), false);
assert.equal(
  minervaAdminControlSurfaces.some((surface) => surface.environmentVariable === "MINERVA_FAUCET_PQ_SEED"),
  true,
);
assert.equal(
  minervaAdminControlSurfaces.some((surface) => surface.id === "pq-admin-simulator" && surface.signerMode === "PQ Native"),
  true,
);
assert.equal(
  minervaAdminControlSurfaces.some((surface) => surface.id === "pq-faucet-treasury-topup" && surface.signerMode === "PQ Native"),
  true,
);

assert.doesNotThrow(() =>
  assertDevnetCompatibilityKey({
    serviceName: "test",
    envVar: "MINERVA_TEST_PRIVATE_KEY",
    configuredPrivateKey: undefined,
    defaultPrivateKey: MINERVA_DEVNET_COMPAT_PRIVATE_KEY,
    rpcUrl: "http://localhost:8545",
  }),
);

assert.throws(
  () =>
    assertDevnetCompatibilityKey({
      serviceName: "test",
      envVar: "MINERVA_TEST_PRIVATE_KEY",
      configuredPrivateKey: MINERVA_DEVNET_COMPAT_PRIVATE_KEY,
      defaultPrivateKey: MINERVA_DEVNET_COMPAT_PRIVATE_KEY,
      rpcUrl: "https://rpc.minerva.example",
    }),
  /refusing known deterministic devnet key/,
);

assert.throws(
  () =>
    assertDevnetCompatibilityKey({
      serviceName: "test",
      envVar: "MINERVA_TEST_PRIVATE_KEY",
      configuredPrivateKey: MINERVA_DEVNET_COMPAT_PRIVATE_KEY,
      defaultPrivateKey: MINERVA_DEVNET_COMPAT_PRIVATE_KEY,
      rpcUrl: "http://localhost:8545",
      networkName: "testnet",
    }),
  /on testnet/,
);

console.log("@minervaquantum/chain-config tests passed");
