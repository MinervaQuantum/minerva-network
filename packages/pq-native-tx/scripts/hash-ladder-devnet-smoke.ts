// Live acceptance of hash-ladder accounts (algorithm 2) on a devnet whose
// minervaHashLadder fork is at block 2: fund a counterfactual MHL-1 account, send
// from it, prove a replayed leaf is refused, deploy it through the 0x…0206 factory
// (nonce kept), rotate to a new key, and prove the old key is refused.
import { encodeFunctionData, parseAbi, type Hex, keccak256, stringToHex } from "viem";
import {
  MINERVA_DEVNET_PQ_SEED,
  MINERVA_HASH_LADDER_ACCOUNT_FACTORY,
  MINERVA_PQ_ALGORITHM_HASH_LADDER_1,
  MINERVA_PQ_TX_CONTEXT,
  deriveMinervaHashLadderAccountAddress,
  deriveMinervaPQAccountAddress,
  generateMLDSA65KeyPair,
  hashMinervaPQTxV1,
  jsonRpc,
  mhl1AccountKey,
  serializeMinervaPQTxV1,
  signMHL1,
  signMinervaPQTxV1,
} from "../src/index.js";

const rpcUrl = process.env.MINERVA_RPC_URL ?? "http://127.0.0.1:18545";
const chainId = 77137;
const target = "0x000000000000000000000000000000000000dEaD" as Hex;
const fees = { gasTipCap: 1_000_000_000n, gasFeeCap: 2_000_000_000n };
const factoryAbi = parseAbi(["function createAccount(bytes32 salt, bytes publicKey) returns (address)"]);
const accountAbi = parseAbi(["function rotateNative(bytes newPublicKey)", "function keyStartNonce() view returns (uint64)"]);

const log = (m: string) => console.log(`[hash-ladder-smoke] ${m}`);
const fail = (m: string): never => { console.error(`[hash-ladder-smoke] FAIL: ${m}`); process.exit(1); };
const nonceOf = async (a: Hex) => BigInt(await jsonRpc<Hex>(rpcUrl, "eth_getTransactionCount", [a, "latest"]));
const balanceOf = async (a: Hex) => BigInt(await jsonRpc<Hex>(rpcUrl, "eth_getBalance", [a, "latest"]));
const codeOf = async (a: Hex) => jsonRpc<Hex>(rpcUrl, "eth_getCode", [a, "latest"]);
const blockNumber = async () => Number(await jsonRpc<Hex>(rpcUrl, "eth_blockNumber", []));

async function waitReceipt(hash: Hex) {
  for (let i = 0; i < 120; i++) {
    const r = await jsonRpc<{ status: Hex; blockNumber: Hex } | null>(rpcUrl, "eth_getTransactionReceipt", [hash]);
    if (r) return r;
    await new Promise((res) => setTimeout(res, 500));
  }
  return fail(`timed out waiting for ${hash}`);
}
async function submit(raw: Hex, label: string) {
  const hash = await jsonRpc<Hex>(rpcUrl, "minerva_sendRawPQTransaction", [raw]);
  const r = await waitReceipt(hash);
  if (r.status !== "0x1") fail(`${label}: ${hash} reverted`);
  log(`${label}: ok in block ${Number(r.blockNumber)}`);
}
async function expectRefused(raw: Hex, label: string) {
  try {
    await jsonRpc<Hex>(rpcUrl, "minerva_sendRawPQTransaction", [raw]);
  } catch (e) {
    log(`${label}: refused (${String((e as Error).message).slice(0, 90)})`);
    return;
  }
  fail(`${label}: the node accepted it`);
}

// Wait for the fork block so the factory is installed.
while ((await blockNumber()) < 3) await new Promise((r) => setTimeout(r, 500));
if ((await codeOf(MINERVA_HASH_LADDER_ACCOUNT_FACTORY)).length <= 2) fail("factory not installed at the fork block");
log(`fork active, factory installed at ${MINERVA_HASH_LADDER_ACCOUNT_FACTORY}`);

// 1. Fund a counterfactual hash-ladder account from the devnet ML-DSA account.
const seed = keccak256(stringToHex("hash-ladder devnet smoke"));
const key0 = mhl1AccountKey(seed, 0);
const account = deriveMinervaHashLadderAccountAddress(key0);
const funder = generateMLDSA65KeyPair(MINERVA_DEVNET_PQ_SEED);
const funderAccount = deriveMinervaPQAccountAddress(funder.publicKey);
await submit(signMinervaPQTxV1({ chainId, nonce: await nonceOf(funderAccount), ...fees, gas: 60_000n, to: account, value: 10n ** 18n,
  pqPublicKey: funder.publicKey, pqPrivateKey: funder.privateKey }).rawTransaction, "fund the hash-ladder account (ML-DSA sender)");

// 2. Two sends from the counterfactual account: leaves 0 and 1.
const send = async (nonce: bigint, key: Hex, s: Hex, policyVersion: number) =>
  signMinervaPQTxV1({ chainId, nonce, ...fees, gas: 60_000n, to: target, value: 1000n, account, pqAlgorithm: MINERVA_PQ_ALGORITHM_HASH_LADDER_1,
    pqPublicKey: key, mhl1Seed: s, policyVersion }).rawTransaction;
await submit(await send(0n, key0, seed, 0), "send from counterfactual account, nonce 0, leaf 0");
await submit(await send(1n, key0, seed, 0), "send, nonce 1, leaf 1");

// 3. Replay leaf 1 at nonce 2: build the transaction by hand with the wrong leaf.
{
  const unsigned = { chainId, nonce: 2n, ...fees, gas: 60_000n, to: target, value: 1000n, account, pqAlgorithm: MINERVA_PQ_ALGORITHM_HASH_LADDER_1, pqPublicKey: key0, policyVersion: 0 };
  const pqSignature = signMHL1(hashMinervaPQTxV1(unsigned), seed, 1, { context: MINERVA_PQ_TX_CONTEXT });
  await expectRefused(serializeMinervaPQTxV1({ ...unsigned, pqSignature }), "leaf 1 reused at nonce 2");
}

// 4. Deploy through the factory, paid by the account itself; the nonce must carry over.
const deployNonce = await nonceOf(account);
await submit(signMinervaPQTxV1({ chainId, nonce: deployNonce, ...fees, gas: 3_000_000n, to: MINERVA_HASH_LADDER_ACCOUNT_FACTORY, value: 0n,
  data: encodeFunctionData({ abi: factoryAbi, functionName: "createAccount", args: [`0x${"00".repeat(32)}`, key0] }),
  account, pqAlgorithm: MINERVA_PQ_ALGORITHM_HASH_LADDER_1, pqPublicKey: key0, mhl1Seed: seed, policyVersion: 0 }).rawTransaction, "self-deploy through the 0x0206 factory");
if ((await codeOf(account)).length <= 2) fail("account has no code after deployment");
const afterDeploy = await nonceOf(account);
if (afterDeploy !== deployNonce + 1n) fail(`nonce after deployment ${afterDeploy}, expected ${deployNonce + 1n}`);
log(`account deployed, nonce kept (${afterDeploy})`);
await submit(await send(afterDeploy, key0, seed, 0), `send from the deployed account, nonce ${afterDeploy}`);

// 5. Rotate to a new key whose startNonce is the rotation nonce plus one.
const rotateNonce = await nonceOf(account);
const seed1 = keccak256(stringToHex("hash-ladder devnet smoke, key 1"));
const key1 = mhl1AccountKey(seed1, rotateNonce + 1n);
await submit(signMinervaPQTxV1({ chainId, nonce: rotateNonce, ...fees, gas: 400_000n, to: account, value: 0n,
  data: encodeFunctionData({ abi: accountAbi, functionName: "rotateNative", args: [key1] }),
  account, pqAlgorithm: MINERVA_PQ_ALGORITHM_HASH_LADDER_1, pqPublicKey: key0, mhl1Seed: seed, policyVersion: 0 }).rawTransaction, "rotate to key 1 (rotateNative)");

// 6. The new key signs at policy version 1, starting at leaf 0; the old key is refused.
const next = await nonceOf(account);
await submit(await send(next, key1, seed1, 1), `send with key 1, nonce ${next}, leaf ${next - (rotateNonce + 1n)}`);
await expectRefused(await send(await nonceOf(account), key0, seed, 1), "old key 0 after rotation");

const spent = 10n ** 18n - (await balanceOf(account));
log(`PASS. Account ${account} sent ${4} value transfers, deployed itself, rotated; spent ${Number(spent) / 1e18} MRV incl. gas`);
