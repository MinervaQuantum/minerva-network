#!/usr/bin/env node
// Submits the sources of the known Minerva testnet contracts to the indexer's verification
// endpoint. Standard JSON inputs come from Foundry (`forge verify-contract
// --show-standard-json-input`), so the compiler settings are exactly the project's.
//
//   MINERVA_INDEXER_URL=https://testnet.minervachain.org/api/indexer node scripts/explorer/verify-contracts.mjs [--only <address>] [--dry-run]
//
// Add contracts to CONTRACTS below (project dir relative to the monorepo, address, path:Name).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const indexerUrl = (process.env.MINERVA_INDEXER_URL ?? "http://127.0.0.1:18549").replace(/\/$/, "");
const forge = process.env.FORGE_BIN ?? `${process.env.HOME}/.foundry/bin/forge`;
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1]?.toLowerCase() : undefined;
const dryRun = args.includes("--dry-run");

const NETWORK = path.join(root, "contracts");
const BRIDGE = path.resolve(root, "../bridge/contracts");

/** Minerva testnet (77138). Genesis system contracts, test assets and the live bridge. */
const CONTRACTS = [
  { project: NETWORK, address: "0x0000000000000000000000000000000000000201", name: "src/SecurityModeRegistry.sol:SecurityModeRegistry", compiler: "0.8.24" },
  { project: NETWORK, address: "0x0000000000000000000000000000000000000202", name: "src/AccountReadinessRegistry.sol:AccountReadinessRegistry", compiler: "0.8.24" },
  { project: NETWORK, address: "0x0000000000000000000000000000000000000203", name: "src/MinervaAccountFactory.sol:MinervaAccountFactory", compiler: "0.8.24" },
  { project: NETWORK, address: "0x0000000000000000000000000000000000000204", name: "src/AccountControlRegistry.sol:AccountControlRegistry", compiler: "0.8.24" },
  { project: NETWORK, address: "0x0000000000000000000000000000000000000205", name: "src/MinervaMigrationReserve.sol:MinervaMigrationReserve", compiler: "0.8.24" },
  // MinervaAccount instances deployed by the factory (immutables differ per account and are masked).
  { project: NETWORK, address: "0x00D9Cb909D1efb61fBe54BdDb938154900eF1493", name: "src/MinervaAccount.sol:MinervaAccount", compiler: "0.8.24" },
  { project: NETWORK, address: "0xe23dAc9C01327095644528a5892F4c7fC680c445", name: "src/MinervaAccount.sol:MinervaAccount", compiler: "0.8.24" },
  { project: NETWORK, address: "0x411F287585f9aeaCfA1A03A229662e89B2e5B6f1", name: "src/test/MinervaTestToken.sol:MinervaTestToken", compiler: "0.8.24" },
  { project: NETWORK, address: "0xa3cb144C854317C247611dF08B8970792e521956", name: "src/test/MinervaTestCollectible.sol:MinervaTestCollectible", compiler: "0.8.24" },
  { project: BRIDGE, address: "0xB5dC041b085407a1c477a351cB6550FB7cA09946", name: "src/MinervaBridgeMessageRegistry.sol:MinervaBridgeMessageRegistry", compiler: "0.8.24" },
  { project: BRIDGE, address: "0xeF5a746d7C5b59Cf069d289c49Aeb47173Bb154c", name: "src/MinervaBridgeGuardianVerifier.sol:MinervaBridgeGuardianVerifier", compiler: "0.8.24" },
  { project: BRIDGE, address: "0x3Fb3777e302e2d9bfea2C70F7BC70fC43ee8682b", name: "src/MinervaNativeBridgeVault.sol:MinervaNativeBridgeVault", compiler: "0.8.24" },
  { project: BRIDGE, address: "0x926Bb1D7bB85F279BFC2650F3B437Fbc7Fb3b076", name: "src/MinervaPQGuardianVerifier.sol:MinervaPQGuardianVerifier", compiler: "0.8.24" },
];

function standardJsonInput(project, address, name) {
  const output = execFileSync(forge, ["verify-contract", "--show-standard-json-input", address, name], { cwd: project, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return JSON.parse(output);
}

let failures = 0;
for (const contract of CONTRACTS) {
  if (only && contract.address.toLowerCase() !== only) continue;
  if (!existsSync(contract.project)) {
    console.log(`skip ${contract.address} ${contract.name}: project ${contract.project} missing`);
    continue;
  }
  const label = `${contract.address} ${contract.name.split(":")[1]}`;
  let input;
  try {
    input = standardJsonInput(contract.project, contract.address, contract.name);
  } catch (error) {
    console.log(`FAIL ${label}: forge: ${error.stderr?.toString().trim() || error.message}`);
    failures++;
    continue;
  }
  if (dryRun) {
    console.log(`dry-run ${label}: ${Object.keys(input.sources).length} sources, settings ${JSON.stringify(input.settings.optimizer)} ${input.settings.evmVersion}`);
    continue;
  }
  const response = await fetch(`${indexerUrl}/contracts/${contract.address}/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ compilerVersion: contract.compiler, contractName: contract.name, standardJsonInput: input }),
  });
  const body = await response.json().catch(() => ({}));
  if (response.ok) {
    console.log(`ok   ${label}: ${body.verified.match} match, ${body.verified.compilerVersion}`);
  } else {
    failures++;
    console.log(`FAIL ${label}: ${response.status} ${body.error ?? ""} ${body.details ? JSON.stringify(body.details).slice(0, 400) : ""}`);
  }
}
process.exit(failures ? 1 : 0);
