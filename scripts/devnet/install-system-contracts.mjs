#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const { ml_dsa65 } = await import(
  pathToFileURL(resolve(rootDir, "packages/pq-native-tx/node_modules/@noble/post-quantum/ml-dsa.js")).href
);
const { concatHex, encodeAbiParameters, getAddress, keccak256 } = await import(
  pathToFileURL(resolve(rootDir, "packages/pq-native-tx/node_modules/viem/_esm/index.js")).href
);

// Minerva system addresses. The precompile lives in the Minerva range
// (0x...4D00-0x...4DFF); 0x...0100 is left to RIP-7212 / EIP-7951.
const systemContracts = {
  mldsa65Precompile: "0x0000000000000000000000000000000000004D00",
  securityModeRegistry: "0x0000000000000000000000000000000000000201",
  accountReadinessRegistry: "0x0000000000000000000000000000000000000202",
  minervaAccountFactory: "0x0000000000000000000000000000000000000203",
  accountControlRegistry: "0x0000000000000000000000000000000000000204",
  migrationReserve: "0x0000000000000000000000000000000000000205",
};

// Migration reserve funding per profile (wei). Mainnet: 1,000,000 MRV from the supply
// statement; devnet: the same figure so the claim path can be exercised; testnet: nothing.
const migrationReserveBalance = {
  "minerva-devnet": "1000000000000000000000000",
  "minerva-mainnet": "1000000000000000000000000",
};

const chainIds = {
  "minerva-devnet": 77137,
  "minerva-testnet": 77138,
  "minerva-mainnet": 77139,
  // and cannot run on this node; kept only so old material can be inspected.
  devnet: 77137,
  testnet: 77138,
  mainnet: 77139,
};

const devnetNetworks = new Set(["minerva-devnet", "devnet"]);

const devnetPQSeed = "0x5151515151515151515151515151515151515151515151515151515151515151";
const zeroSalt = "0x0000000000000000000000000000000000000000000000000000000000000000";
const oldDevnetPQAddress = "33e55502efe1906a008b2b87873ef080ecef14dc";
const oldDevnetCompatAlloc = [
  oldDevnetPQAddress,
  "f39fd6e51aad88f6f4ce6ab8827279cfffb92266",
  "70997970c51812dc3a010c7d01b50e0d17dc79c8",
  "3c44cdddb6a900fa2b585dd299e03d12fa4293bc",
];

function parseArgs(argv) {
  const args = {
    network: process.env.MINERVA_NETWORK ?? process.env.MINERVA_NETWORK_PROFILE ?? "minerva-devnet",
    genesis: undefined,
    deploymentsDir: undefined,
    skipGeneratedSources: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--network") args.network = argv[++i];
    else if (arg === "--genesis") args.genesis = argv[++i];
    else if (arg === "--deployments-dir") args.deploymentsDir = argv[++i];
    else if (arg === "--skip-generated-sources") args.skipGeneratedSources = true;
    else throw new Error(`unsupported argument: ${arg}`);
  }

  if (!Object.hasOwn(chainIds, args.network)) {
    throw new Error(`unsupported network "${args.network}". Use ${Object.keys(chainIds).join(", ")}.`);
  }
  return args;
}

function readArtifact(contractName) {
  const artifactPath = resolve(rootDir, `contracts/out/${contractName}.sol/${contractName}.json`);
  return JSON.parse(readFileSync(artifactPath, "utf8"));
}

function hexNoPrefix(hex) {
  if (typeof hex !== "string" || !/^0x[0-9a-fA-F]*$/.test(hex)) {
    throw new Error(`invalid hex: ${hex}`);
  }
  return hex.slice(2);
}

function addressWord(address) {
  return hexNoPrefix(getAddress(address)).toLowerCase().padStart(64, "0");
}

function normalizeBytecode(bytecode) {
  const object = typeof bytecode === "string" ? bytecode : bytecode?.object;
  if (typeof object !== "string" || !/^0x[0-9a-fA-F]*$/.test(object)) {
    throw new Error("artifact bytecode is missing or invalid");
  }
  return object.toLowerCase();
}

function patchImmutableReferences(bytecode, immutableReferences, replacements) {
  const bytes = hexNoPrefix(bytecode).split("");
  for (const [immutableId, refs] of Object.entries(immutableReferences ?? {})) {
    const replacement = replacements[immutableId];
    if (!replacement) throw new Error(`no replacement provided for immutable ${immutableId}`);
    const replacementHex = addressWord(replacement);
    for (const ref of refs) {
      if (ref.length !== 32) throw new Error(`immutable ${immutableId} has unsupported length ${ref.length}`);
      const start = ref.start * 2;
      bytes.splice(start, ref.length * 2, ...replacementHex);
    }
  }
  return `0x${bytes.join("")}`;
}

function bytesToHex(bytes) {
  return `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

function hexToBytes(hex) {
  const value = hexNoPrefix(hex);
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function deriveAccountAddress(accountCreationCode, publicKey, salt = zeroSalt) {
  const constructorArgs = encodeAbiParameters(
    [{ type: "bytes" }, { type: "address" }, { type: "address" }],
    [
      publicKey,
      systemContracts.securityModeRegistry,
      systemContracts.accountReadinessRegistry,
    ],
  );
  const initCodeHash = keccak256(concatHex([accountCreationCode, constructorArgs]));
  const digest = keccak256(
    concatHex([
      `0xff${systemContracts.minervaAccountFactory.slice(2)}${hexNoPrefix(salt)}${initCodeHash.slice(2)}`,
    ]),
  );
  return getAddress(`0x${digest.slice(-40)}`);
}

function writeGeneratedSources(accountCreationCode) {
  const tsPath = resolve(rootDir, "packages/pq-native-tx/src/system-contracts.ts");
  writeFileSync(
    tsPath,
    `// Generated by scripts/devnet/install-system-contracts.mjs. Do not edit by hand.\n` +
      `import type { Hex } from "viem";\n\n` +
      `export const MINERVA_MLDSA65_PRECOMPILE = "${systemContracts.mldsa65Precompile}" as const satisfies Hex;\n` +
      `export const MINERVA_SECURITY_MODE_REGISTRY = "${systemContracts.securityModeRegistry}" as const satisfies Hex;\n` +
      `export const MINERVA_ACCOUNT_READINESS_REGISTRY = "${systemContracts.accountReadinessRegistry}" as const satisfies Hex;\n` +
      `export const MINERVA_ACCOUNT_FACTORY = "${systemContracts.minervaAccountFactory}" as const satisfies Hex;\n` +
      `export const MINERVA_ACCOUNT_CONTROL_REGISTRY = "${systemContracts.accountControlRegistry}" as const satisfies Hex;\n` +
      `export const MINERVA_MIGRATION_RESERVE = "${systemContracts.migrationReserve}" as const satisfies Hex;\n` +
      `export const MINERVA_ACCOUNT_CREATION_CODE = "${accountCreationCode}" as const satisfies Hex;\n`,
  );

  const goPath = resolve(rootDir, "clients/minerva-node/coregeth/core/types/tx_minerva_system_contracts_gen.go");
  writeFileSync(
    goPath,
    `// Code generated by scripts/devnet/install-system-contracts.mjs; DO NOT EDIT.\n\n` +
      `package types\n\n` +
      `const (\n` +
      `\tminervaSystemSecurityModeRegistryHex = "${systemContracts.securityModeRegistry}"\n` +
      `\tminervaSystemAccountReadinessRegistryHex = "${systemContracts.accountReadinessRegistry}"\n` +
      `\tminervaSystemAccountFactoryHex = "${systemContracts.minervaAccountFactory}"\n` +
      `\tminervaAccountCreationCodeHex = "${accountCreationCode}"\n` +
      `)\n`,
  );
}

function writeDeployments(network, deploymentsDir, devnetAccountAddress) {
  mkdirSync(deploymentsDir, { recursive: true });
  const deploymentsFile = resolve(deploymentsDir, "deployments.json");
  let existing = {};
  try {
    existing = JSON.parse(readFileSync(deploymentsFile, "utf8"));
  } catch {
    existing = {};
  }

  const deployments = {
    chainId: chainIds[network],
    deploymentMode: "genesis-system-contracts",
    systemInstalled: true,
    securityModeRegistry: systemContracts.securityModeRegistry,
    accountReadinessRegistry: systemContracts.accountReadinessRegistry,
    minervaAccountFactory: systemContracts.minervaAccountFactory,
    accountControlRegistry: systemContracts.accountControlRegistry,
    mldsa65Precompile: systemContracts.mldsa65Precompile,
    devnetPQAccount: devnetNetworks.has(network) ? devnetAccountAddress : undefined,
    minervaNativeBridge: existing.minervaNativeBridge,
  };

  writeFileSync(
    deploymentsFile,
    `${JSON.stringify(deployments, null, 2)}\n`,
  );
}

function updateGenesis(network, genesisPath, systemBytecodes, devnetAccountAddress) {
  const genesis = JSON.parse(readFileSync(genesisPath, "utf8"));
  genesis.alloc ??= {};

  if (devnetNetworks.has(network)) {
    for (const address of oldDevnetCompatAlloc) delete genesis.alloc[address];
    genesis.alloc[devnetAccountAddress.slice(2).toLowerCase()] = {
      // Minerva devnet prefund: 1,000,000 MRV. Mainnet allocations come from the
      // published supply statement, never from this script.
      balance: network === "minerva-devnet" ? "1000000000000000000000000" : "100000000000000000000000000",
    };
  }

  genesis.alloc[systemContracts.securityModeRegistry.slice(2).toLowerCase()] = {
    balance: "0x0",
    code: systemBytecodes.securityModeRegistry,
  };
  genesis.alloc[systemContracts.accountReadinessRegistry.slice(2).toLowerCase()] = {
    balance: "0x0",
    code: systemBytecodes.accountReadinessRegistry,
  };
  genesis.alloc[systemContracts.minervaAccountFactory.slice(2).toLowerCase()] = {
    balance: "0x0",
    code: systemBytecodes.minervaAccountFactory,
  };
  genesis.alloc[systemContracts.accountControlRegistry.slice(2).toLowerCase()] = {
    balance: "0x0",
    code: systemBytecodes.accountControlRegistry,
  };
  // MinervaMigrationReserve: slot 0 is the controller (the devnet PQ account on
  // devnet; unset on testnet, which freezes the reserve; the treasury PQ account
  // on mainnet once it exists).
  // Mainnet: MINERVA_MIGRATION_RESERVE_CONTROLLER names the PQ account that publishes the claim root.
  const mainnetController = process.env.MINERVA_MIGRATION_RESERVE_CONTROLLER;
  if (mainnetController !== undefined && !/^0x[0-9a-fA-F]{40}$/.test(mainnetController)) {
    throw new Error("MINERVA_MIGRATION_RESERVE_CONTROLLER must be a 0x address");
  }
  const reserveController = devnetNetworks.has(network)
    ? devnetAccountAddress
    : network === "minerva-mainnet" && mainnetController
      ? getAddress(mainnetController)
      : undefined;
  genesis.alloc[systemContracts.migrationReserve.slice(2).toLowerCase()] = {
    balance: migrationReserveBalance[network] ?? "0x0",
    code: systemBytecodes.migrationReserve,
    ...(reserveController
      ? { storage: { "0x0000000000000000000000000000000000000000000000000000000000000000": `0x${reserveController.slice(2).toLowerCase().padStart(64, "0")}` } }
      : {}),
  };

  writeFileSync(genesisPath, `${JSON.stringify(genesis, null, 2)}\n`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const genesisPath = resolve(rootDir, args.genesis ?? `clients/minerva-node/config/${args.network}/genesis.json`);
  const deploymentsDir = resolve(rootDir, args.deploymentsDir ?? `contracts/deployments/${args.network}`);

  const securityArtifact = readArtifact("SecurityModeRegistry");
  const readinessArtifact = readArtifact("AccountReadinessRegistry");
  const factoryArtifact = readArtifact("MinervaAccountFactory");
  const accountArtifact = readArtifact("MinervaAccount");
  const controlArtifact = readArtifact("AccountControlRegistry");
  const reserveArtifact = readArtifact("MinervaMigrationReserve");

  const accountCreationCode = normalizeBytecode(accountArtifact.bytecode);
  // Immutable reference ids are AST node ids and shift whenever the sources
  // change. The factory declares securityModeRegistry first and
  // accountReadinessRegistry second, so the ascending id order is stable.
  const immutableIds = Object.keys(factoryArtifact.deployedBytecode.immutableReferences ?? {})
    .map(Number)
    .sort((a, b) => a - b);
  if (immutableIds.length !== 2) {
    throw new Error(`expected 2 factory immutables, found ${immutableIds.length}`);
  }
  const factoryBytecode = patchImmutableReferences(
    normalizeBytecode(factoryArtifact.deployedBytecode),
    factoryArtifact.deployedBytecode.immutableReferences,
    {
      [immutableIds[0]]: systemContracts.securityModeRegistry,
      [immutableIds[1]]: systemContracts.accountReadinessRegistry,
    },
  );

  const devnetKeypair = ml_dsa65.keygen(hexToBytes(devnetPQSeed));
  const devnetPublicKey = bytesToHex(devnetKeypair.publicKey);
  const devnetAccountAddress = deriveAccountAddress(accountCreationCode, devnetPublicKey);

  if (!args.skipGeneratedSources) writeGeneratedSources(accountCreationCode);

  writeDeployments(args.network, deploymentsDir, devnetAccountAddress);
  updateGenesis(args.network, genesisPath, {
    securityModeRegistry: normalizeBytecode(securityArtifact.deployedBytecode),
    accountReadinessRegistry: normalizeBytecode(readinessArtifact.deployedBytecode),
    minervaAccountFactory: factoryBytecode,
    accountControlRegistry: normalizeBytecode(controlArtifact.deployedBytecode),
    migrationReserve: normalizeBytecode(reserveArtifact.deployedBytecode),
  }, devnetAccountAddress);

  console.log(`[minerva-system-contracts] ${args.network} system contracts installed into ${genesisPath}`);
  console.log(`[minerva-system-contracts] deployments written to ${resolve(deploymentsDir, "deployments.json")}`);
  if (devnetNetworks.has(args.network)) {
    console.log(`[minerva-system-contracts] devnet PQ account ${devnetAccountAddress}`);
  }
}

main();
