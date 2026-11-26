/**
 * Deploys the wallet test assets (MinervaTestToken, MinervaTestCollectible) on a Minerva network
 * from the treasury account, using MinervaPQTxV1 contract-creation envelopes (no `to`).
 *
 *   MINERVA_TREASURY_SEED_FILE=~/.minerva/minerva-testnet-treasury.seed \
 *   MINERVA_RPC_URL=https://testnet.minervachain.org/rpc \
 *   pnpm --dir packages/sdk exec tsx scripts/deploy-test-assets.mts
 *
 * Writes contracts/deployments/<network>/test-assets.json. Never prints the seed.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeAbiParameters, encodeFunctionData, parseAbi, type Hex } from "viem";
import { createMinervaClient, createPQAccount, minervaTestnet, minervaDevnet, sendPQTransaction } from "../src/index";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const networkName = process.env.MINERVA_NETWORK ?? "testnet";
const network = networkName === "devnet" ? minervaDevnet : minervaTestnet;
const rpcUrl = process.env.MINERVA_RPC_URL ?? (networkName === "devnet" ? "http://127.0.0.1:8545" : "https://testnet.minervachain.org/rpc");
const seedFile = (process.env.MINERVA_TREASURY_SEED_FILE ?? join(homedir(), ".minerva", "minerva-testnet-treasury.seed")).replace(/^~/, homedir());
const expectedTreasury = process.env.MINERVA_TREASURY_ADDRESS?.toLowerCase();

const seed = readFileSync(seedFile, "utf8").trim() as Hex;
if (!/^0x[0-9a-fA-F]{64}$/.test(seed)) throw new Error("seed file must hold a 32-byte hex seed");
const treasury = createPQAccount({ seed });
if (expectedTreasury && treasury.address.toLowerCase() !== expectedTreasury) {
  throw new Error(`seed derives ${treasury.address}, expected ${expectedTreasury}`);
}
const client = createMinervaClient({ network, rpcUrl });

async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const payload = (await response.json()) as { result?: T; error?: { message?: string } };
  if (payload.error) throw new Error(`${method}: ${payload.error.message}`);
  return payload.result as T;
}

function artifact(name: string) {
  const json = JSON.parse(readFileSync(join(root, "contracts", "out", `${name}.sol`, `${name}.json`), "utf8")) as {
    bytecode: { object: Hex };
  };
  return json.bytecode.object;
}

async function waitForReceipt(hash: Hex) {
  for (let i = 0; i < 90; i += 1) {
    const receipt = await rpc<{ status: string; contractAddress?: Hex; blockNumber: string; gasUsed: string } | null>("eth_getTransactionReceipt", [hash]);
    if (receipt) return receipt;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error(`no receipt for ${hash} after 270 s`);
}

async function send(args: { to?: Hex; data: Hex; gas: bigint; label: string }) {
  const nonce = BigInt(await rpc<string>("eth_getTransactionCount", [treasury.address, "pending"]));
  const gasPrice = BigInt(await rpc<string>("eth_gasPrice"));
  const gasTipCap = gasPrice > 1_000_000_000n ? gasPrice : 1_000_000_000n;
  const gasFeeCap = gasTipCap * 2n;
  const result = await sendPQTransaction(client, {
    nonce,
    gasTipCap,
    gasFeeCap,
    gas: args.gas,
    to: args.to,
    value: 0n,
    data: args.data,
    pqPublicKey: treasury.publicKey,
    pqPrivateKey: treasury.privateKey,
    factorySalt: treasury.factorySalt,
  });
  const hash = (result as { hash?: Hex; transactionHash?: Hex }).hash ?? (result as { transactionHash?: Hex }).transactionHash;
  if (!hash) throw new Error(`${args.label}: no hash in ${JSON.stringify(result)}`);
  process.stdout.write(`[test-assets] ${args.label}: ${hash} (nonce ${nonce})\n`);
  const receipt = await waitForReceipt(hash);
  if (receipt.status !== "0x1") throw new Error(`${args.label} failed in block ${Number(receipt.blockNumber)}`);
  process.stdout.write(`[test-assets]   mined in block ${Number(receipt.blockNumber)}, gas ${Number(receipt.gasUsed)}\n`);
  return { hash, receipt };
}

async function main() {
  process.stdout.write(`[test-assets] network ${network.name} (${network.chainId}) via ${rpcUrl}\n`);
  process.stdout.write(`[test-assets] treasury ${treasury.address}\n`);
  const balance = BigInt(await rpc<string>("eth_getBalance", [treasury.address, "latest"]));
  if (balance < 10n ** 17n) throw new Error(`treasury balance too low: ${balance} wei`);

  const tokenInit = (artifact("MinervaTestToken") + encodeAbiParameters([{ type: "uint256" }], [1_000_000n * 10n ** 18n]).slice(2)) as Hex;
  const token = await send({ data: tokenInit, gas: 3_000_000n, label: "deploy MinervaTestToken" });
  const tokenAddress = token.receipt.contractAddress;
  if (!tokenAddress) throw new Error("token deployment returned no contract address");

  const collectibleInit = artifact("MinervaTestCollectible");
  const collectible = await send({ data: collectibleInit, gas: 4_500_000n, label: "deploy MinervaTestCollectible" });
  const collectibleAddress = collectible.receipt.contractAddress;
  if (!collectibleAddress) throw new Error("collectible deployment returned no contract address");

  const nftAbi = parseAbi(["function mint(address to) returns (uint256)"]);
  const mints: Hex[] = [];
  for (let i = 0; i < 3; i += 1) {
    const mint = await send({
      to: collectibleAddress,
      data: encodeFunctionData({ abi: nftAbi, functionName: "mint", args: [treasury.address] }),
      gas: 400_000n,
      label: `mint MTC #${i + 1}`,
    });
    mints.push(mint.hash);
  }

  const out = {
    network: network.name,
    chainId: network.chainId,
    deployedAt: new Date().toISOString(),
    deployer: treasury.address,
    minervaTestToken: { address: tokenAddress, symbol: "MTT", decimals: 18, initialSupply: "1000000", deployTx: token.hash },
    minervaTestCollectible: { address: collectibleAddress, symbol: "MTC", deployTx: collectible.hash, mintTxs: mints },
  };
  const dir = join(root, "contracts", "deployments", networkName);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "test-assets.json"), JSON.stringify(out, null, 2) + "\n");
  process.stdout.write(`[test-assets] wrote ${join(dir, "test-assets.json")}\n`);
  process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`[test-assets] ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
