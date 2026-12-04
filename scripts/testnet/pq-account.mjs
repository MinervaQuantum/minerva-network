#!/usr/bin/env node
// Minerva PQ account from a seed file: prints the address and public key, never the seed.
//
//   node scripts/testnet/pq-account.mjs --new ~/.minerva/minerva-mainnet-admin.seed   # create (mode 600)
//   node scripts/testnet/pq-account.mjs --seed-file ~/.minerva/minerva-mainnet-admin.seed
//
// Writes <seed>.pub and <seed>.address next to the seed (public material only). The address is the
// zero-salt Minerva account of the key, the same derivation the wallet and the faucet use.
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const pq = await import(pathToFileURL(resolve(rootDir, "packages/pq-native-tx/dist/index.js")).href);
function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const expand = (p) => resolve(p.replace(/^~(?=$|\/)/, homedir()));
const newFile = argValue("--new");
const seedFile = expand(newFile ?? argValue("--seed-file") ?? "");
if (!seedFile) throw new Error("pass --new <file> or --seed-file <file>");
let seed;
if (newFile) {
  if (existsSync(seedFile)) throw new Error(`${seedFile} exists; refusing to overwrite a seed`);
  seed = `0x${randomBytes(32).toString("hex")}`;
  writeFileSync(seedFile, `${seed}\n`, { mode: 0o600 });
  chmodSync(seedFile, 0o600);
} else {
  seed = readFileSync(seedFile, "utf8").trim();
}
if (!/^0x[0-9a-fA-F]{64}$/.test(seed)) throw new Error("seed file must hold one 0x-prefixed 32-byte hex seed");
const { publicKey } = pq.generateMLDSA65KeyPair(seed);
const address = pq.deriveMinervaPQAccountAddress(publicKey);
writeFileSync(`${seedFile}.pub`, `${publicKey}\n`);
writeFileSync(`${seedFile}.address`, `${address}\n`);
console.log(JSON.stringify({ seedFile, address, publicKeyBytes: (publicKey.length - 2) / 2, publicKeyFile: `${seedFile}.pub` }, null, 2));
