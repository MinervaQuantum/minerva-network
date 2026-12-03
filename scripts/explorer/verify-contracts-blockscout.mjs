#!/usr/bin/env node
// Submits the known Minerva testnet contracts to a Blockscout instance (standard JSON input) and
// waits for the verification result. Shares the contract list with verify-contracts.mjs.
//
//   MINERVA_BLOCKSCOUT_URL=https://blockscout.minervachain.org node scripts/explorer/verify-contracts-blockscout.mjs [--only <address>] [--dry-run]
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const blockscoutUrl = (process.env.MINERVA_BLOCKSCOUT_URL ?? "https://blockscout.minervachain.org").replace(/\/$/, "");
const forge = process.env.FORGE_BIN ?? `${process.env.HOME}/.foundry/bin/forge`;
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1]?.toLowerCase() : undefined;
const dryRun = args.includes("--dry-run");

const NETWORK = path.join(root, "contracts");
const BRIDGE = path.resolve(root, "../bridge/contracts");
const COMPILER = "v0.8.24+commit.e11b9ed9";
const LICENSE = "mit";

/** Keep in step with verify-contracts.mjs. */
const CONTRACTS = [
  { project: NETWORK, address: "0x0000000000000000000000000000000000000201", name: "src/SecurityModeRegistry.sol:SecurityModeRegistry" },
  { project: NETWORK, address: "0x0000000000000000000000000000000000000202", name: "src/AccountReadinessRegistry.sol:AccountReadinessRegistry" },
  { project: NETWORK, address: "0x0000000000000000000000000000000000000203", name: "src/MinervaAccountFactory.sol:MinervaAccountFactory" },
  { project: NETWORK, address: "0x0000000000000000000000000000000000000204", name: "src/AccountControlRegistry.sol:AccountControlRegistry" },
  { project: NETWORK, address: "0x0000000000000000000000000000000000000205", name: "src/MinervaMigrationReserve.sol:MinervaMigrationReserve" },
  { project: NETWORK, address: "0x00D9Cb909D1efb61fBe54BdDb938154900eF1493", name: "src/MinervaAccount.sol:MinervaAccount" },
  { project: NETWORK, address: "0xe23dAc9C01327095644528a5892F4c7fC680c445", name: "src/MinervaAccount.sol:MinervaAccount" },
  { project: NETWORK, address: "0x411F287585f9aeaCfA1A03A229662e89B2e5B6f1", name: "src/test/MinervaTestToken.sol:MinervaTestToken" },
  { project: NETWORK, address: "0xa3cb144C854317C247611dF08B8970792e521956", name: "src/test/MinervaTestCollectible.sol:MinervaTestCollectible" },
  { project: BRIDGE, address: "0xB5dC041b085407a1c477a351cB6550FB7cA09946", name: "src/MinervaBridgeMessageRegistry.sol:MinervaBridgeMessageRegistry" },
  { project: BRIDGE, address: "0xeF5a746d7C5b59Cf069d289c49Aeb47173Bb154c", name: "src/MinervaBridgeGuardianVerifier.sol:MinervaBridgeGuardianVerifier" },
  { project: BRIDGE, address: "0x3Fb3777e302e2d9bfea2C70F7BC70fC43ee8682b", name: "src/MinervaNativeBridgeVault.sol:MinervaNativeBridgeVault" },
  { project: BRIDGE, address: "0x926Bb1D7bB85F279BFC2650F3B437Fbc7Fb3b076", name: "src/MinervaPQGuardianVerifier.sol:MinervaPQGuardianVerifier" },
];

function standardJsonInput(project, address, name) {
  const output = execFileSync(forge, ["verify-contract", "--show-standard-json-input", address, name], { cwd: project, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return JSON.parse(output);
}

async function status(address) {
  const response = await fetch(`${blockscoutUrl}/api/v2/smart-contracts/${address}`);
  if (!response.ok) return { verified: false };
  const body = await response.json();
  return { verified: Boolean(body.is_verified), partial: Boolean(body.is_partially_verified), name: body.name };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failures = 0;
for (const contract of CONTRACTS) {
  if (only && contract.address.toLowerCase() !== only) continue;
  if (!existsSync(contract.project)) {
    console.log(`skip ${contract.address}: project ${contract.project} missing`);
    continue;
  }
  const label = `${contract.address} ${contract.name.split(":")[1]}`;
  const before = await status(contract.address);
  if (before.verified) {
    console.log(`ok   ${label}: already verified${before.partial ? " (partial)" : ""}`);
    continue;
  }
  let input;
  try {
    input = standardJsonInput(contract.project, contract.address, contract.name);
  } catch (error) {
    console.log(`FAIL ${label}: forge: ${error.stderr?.toString().trim() || error.message}`);
    failures++;
    continue;
  }
  if (dryRun) {
    console.log(`dry-run ${label}: ${Object.keys(input.sources).length} sources`);
    continue;
  }
  const form = new FormData();
  form.set("compiler_version", COMPILER);
  form.set("license_type", LICENSE);
  form.set("contract_name", contract.name);
  form.set("autodetect_constructor_args", "true");
  form.set("files[0]", new Blob([JSON.stringify(input)], { type: "application/json" }), "input.json");
  const response = await fetch(`${blockscoutUrl}/api/v2/smart-contracts/${contract.address}/verification/via/standard-input`, { method: "POST", body: form });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    failures++;
    console.log(`FAIL ${label}: ${response.status} ${JSON.stringify(body).slice(0, 300)}`);
    continue;
  }
  let result = { verified: false };
  for (let attempt = 0; attempt < 30 && !result.verified; attempt++) {
    await sleep(4000);
    result = await status(contract.address);
  }
  if (result.verified) console.log(`ok   ${label}: verified${result.partial ? " (partial)" : ""}`);
  else {
    failures++;
    console.log(`FAIL ${label}: submitted (${body.message ?? "accepted"}) but not verified after 2 minutes`);
  }
}
process.exit(failures ? 1 : 0);
