#!/usr/bin/env node
// Send native MRV from a PQ account whose seed is in a file: node scripts/testnet/pq-send.mjs
//   --seed-file ~/.minerva/x.seed --to 0x... --mrv 25 [--rpc https://mainnet.minervachain.org/rpc]
//   [--network mainnet|testnet|devnet]. Prints the transaction hash and the balances; never the seed.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const sdk = await import(pathToFileURL(resolve(rootDir, "packages/sdk/dist/index.js")).href);
const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith("--") ? [a.slice(2), all[i + 1]] : [])).filter((e) => e.length));
if (!args["seed-file"] || !args.to || !args.mrv) {
  console.error("usage: pq-send.mjs --seed-file <file> --to <address> --mrv <amount> [--rpc <url>] [--network mainnet|testnet|devnet]");
  process.exit(2);
}
const seed = readFileSync(args["seed-file"].replace(/^~/, process.env.HOME), "utf8").trim();
const networkName = args.network ?? "mainnet";
const client = sdk.createMinervaClient({ networkName, rpcUrl: args.rpc });
const account = sdk.createPQAccount({ seed });
const [whole, frac = ""] = String(args.mrv).split(".");
const value = BigInt(whole) * 10n ** 18n + BigInt((frac + "0".repeat(18)).slice(0, 18));
const nonce = await client.getTransactionCount(account.address, "pending");
const gasPrice = BigInt(await client.request("eth_gasPrice"));
const before = await client.getBalance(account.address);
const result = await sdk.sendPQTransaction(client, {
  pqPrivateKey: account.privateKey,
  pqPublicKey: account.publicKey,
  factorySalt: account.factorySalt,
  nonce,
  to: args.to,
  value,
  gas: 100000n,
  gasTipCap: 1000000000n,
  gasFeeCap: gasPrice * 2n + 1000000000n,
  data: "0x",
});
const receipt = await client.waitForTransactionReceipt(result.transactionHash, { timeoutMs: 120000 });
console.log(JSON.stringify({
  from: account.address, to: args.to, mrv: args.mrv, transactionHash: result.transactionHash,
  status: receipt.status, blockNumber: receipt.blockNumber,
  fromBalanceBefore: before.toString(), toBalanceAfter: (await client.getBalance(args.to)).toString(),
}, null, 2));
