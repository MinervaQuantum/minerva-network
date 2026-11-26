/**
 * Sends test MRV and MinervaTestToken (MTT) from the treasury to an address on a Minerva network,
 * for demos and screenshots. Uses MinervaPQTxV1 envelopes from the treasury's PQ account.
 *
 *   MINERVA_TREASURY_SEED_FILE=~/.minerva/minerva-testnet-treasury.seed \
 *   pnpm --dir packages/sdk exec tsx scripts/fund-test-account.mts 0xRecipient [mrvAmount] [mttAmount]
 *
 * Defaults: 10 MRV and 1250 MTT. Never prints the seed.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeFunctionData, parseAbi, parseUnits, type Hex } from "viem";
import { createMinervaClient, createPQAccount, minervaTestnet, minervaDevnet, sendPQTransaction } from "../src/index";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const networkName = process.env.MINERVA_NETWORK ?? "testnet";
const network = networkName === "devnet" ? minervaDevnet : minervaTestnet;
const rpcUrl = process.env.MINERVA_RPC_URL ?? (networkName === "devnet" ? "http://127.0.0.1:8545" : "https://testnet.minervachain.org/rpc");
const seedFile = (process.env.MINERVA_TREASURY_SEED_FILE ?? join(homedir(), ".minerva", "minerva-testnet-treasury.seed")).replace(/^~/, homedir());

const [recipientArg, mrvArg = "10", mttArg = "1250"] = process.argv.slice(2);
if (!recipientArg || !/^0x[0-9a-fA-F]{40}$/.test(recipientArg)) throw new Error("usage: fund-test-account.mts 0xRecipient [mrv] [mtt]");
const recipient = recipientArg as Hex;

const seed = readFileSync(seedFile, "utf8").trim() as Hex;
if (!/^0x[0-9a-fA-F]{64}$/.test(seed)) throw new Error("seed file must hold a 32-byte hex seed");
const treasury = createPQAccount({ seed });
const client = createMinervaClient({ network, rpcUrl });

const assets = JSON.parse(readFileSync(join(root, "contracts", "deployments", networkName, "test-assets.json"), "utf8")) as {
  minervaTestToken: { address: Hex; decimals: number };
};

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

async function waitForReceipt(hash: Hex) {
  for (let i = 0; i < 90; i += 1) {
    const receipt = await rpc<{ status: string; blockNumber: string } | null>("eth_getTransactionReceipt", [hash]);
    if (receipt) return receipt;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error(`no receipt for ${hash} after 270 s`);
}

async function send(args: { to: Hex; value: bigint; data: Hex; gas: bigint; label: string }) {
  const nonce = BigInt(await rpc<string>("eth_getTransactionCount", [treasury.address, "pending"]));
  const gasPrice = BigInt(await rpc<string>("eth_gasPrice"));
  const gasTipCap = gasPrice > 1_000_000_000n ? gasPrice : 1_000_000_000n;
  const result = await sendPQTransaction(client, {
    nonce,
    gasTipCap,
    gasFeeCap: gasTipCap * 2n,
    gas: args.gas,
    to: args.to,
    value: args.value,
    data: args.data,
    pqPublicKey: treasury.publicKey,
    pqPrivateKey: treasury.privateKey,
    factorySalt: treasury.factorySalt,
  });
  const hash = (result as { hash?: Hex; transactionHash?: Hex }).hash ?? (result as { transactionHash?: Hex }).transactionHash;
  if (!hash) throw new Error(`${args.label}: no hash in ${JSON.stringify(result)}`);
  process.stdout.write(`[fund] ${args.label}: ${hash}\n`);
  const receipt = await waitForReceipt(hash);
  if (receipt.status !== "0x1") throw new Error(`${args.label} failed in block ${Number(receipt.blockNumber)}`);
  process.stdout.write(`[fund]   mined in block ${Number(receipt.blockNumber)}\n`);
}

async function main() {
  process.stdout.write(`[fund] ${network.name} via ${rpcUrl}, treasury ${treasury.address} -> ${recipient}\n`);
  const erc20 = parseAbi(["function transfer(address to, uint256 amount) returns (bool)"]);
  const mrv = parseUnits(mrvArg, 18);
  if (mrv > 0n) await send({ to: recipient, value: mrv, data: "0x", gas: 100_000n, label: `send ${mrvArg} MRV` });
  const mtt = parseUnits(mttArg, assets.minervaTestToken.decimals);
  if (mtt > 0n) {
    await send({
      to: assets.minervaTestToken.address,
      value: 0n,
      data: encodeFunctionData({ abi: erc20, functionName: "transfer", args: [recipient, mtt] }),
      gas: 200_000n,
      label: `send ${mttArg} MTT`,
    });
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
