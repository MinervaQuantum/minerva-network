// Live acceptance of the Minerva account-control rule: deploy an account, rotate
// its control key on-chain, then prove the old key is refused on the native path
// and the new key (at policy version 1) is accepted.
import { decodeFunctionResult, encodeFunctionData, getAddress, parseAbi, type Hex } from "viem";
import {
  MINERVA_PQ_ACCOUNT_DOMAIN,
  MINERVA_ACCOUNT_CONTROL_REGISTRY,
  MINERVA_ACCOUNT_FACTORY,
  MINERVA_DEVNET_PQ_SEED,
  MINERVA_ZERO_HASH,
  controlCommitment,
  deriveMinervaPQAccountAddress,
  generateMLDSA65KeyPair,
  jsonRpc,
  signMLDSA65,
  signMinervaPQTxV1,
} from "../src/index.js";

const rpcUrl = process.env.MINERVA_RPC_URL ?? "http://127.0.0.1:8545";
const chainId = Number(process.env.MINERVA_NETWORK_ID ?? "77137");
const target = "0x000000000000000000000000000000000000dEaD" as Hex;

const factoryAbi = parseAbi(["function createAccount(bytes32 salt, bytes pqPublicKey) returns (address)"]);
const accountAbi = parseAbi([
  "function rotateMessage(uint256 expectedNonce, bytes newPQPublicKey) view returns (bytes)",
  "function rotatePQKey(bytes newPQPublicKey, uint256 expectedNonce, bytes signature)",
  "function nonce() view returns (uint256)",
  "function policyVersion() view returns (uint32)",
  "function pqPublicKeyCommitment() view returns (bytes32)",
]);

interface Control { deployed: boolean; exists: boolean; commitment: Hex; policyVersion: Hex; controlRuleActive: boolean }

function log(message: string) { console.log(`[minerva-rotation-smoke] ${message}`); }
function fail(message: string): never { console.error(`[minerva-rotation-smoke] FAIL: ${message}`); process.exit(1); }

async function nonceOf(address: Hex): Promise<bigint> {
  return BigInt(await jsonRpc<Hex>(rpcUrl, "eth_getTransactionCount", [address, "latest"]));
}
async function balanceOf(address: Hex): Promise<bigint> {
  return BigInt(await jsonRpc<Hex>(rpcUrl, "eth_getBalance", [address, "latest"]));
}
async function call(to: Hex, data: Hex): Promise<Hex> {
  return jsonRpc<Hex>(rpcUrl, "eth_call", [{ to, data }, "latest"]);
}
async function control(address: Hex): Promise<Control> {
  return jsonRpc<Control>(rpcUrl, "minerva_getAccountControl", [address]);
}
async function waitReceipt(hash: Hex): Promise<{ status: Hex; blockNumber: Hex }> {
  for (let i = 0; i < 90; i++) {
    const receipt = await jsonRpc<{ status: Hex; blockNumber: Hex } | null>(rpcUrl, "eth_getTransactionReceipt", [hash]);
    if (receipt) return receipt;
    await new Promise((r) => setTimeout(r, 1000));
  }
  fail(`timed out waiting for receipt ${hash}`);
}
async function sendNative(params: {
  publicKey: Hex; privateKey: Hex; salt: Hex; to: Hex; value: bigint; data?: Hex; gas: bigint; policyVersion: number; label: string; account?: Hex;
}): Promise<Hex> {
  const account = params.account ?? deriveMinervaPQAccountAddress(params.publicKey, params.salt);
  const signed = signMinervaPQTxV1({
    chainId, nonce: await nonceOf(account), gasTipCap: 1_000_000_000n, gasFeeCap: 2_000_000_000n, gas: params.gas,
    factorySalt: params.salt, to: params.to, value: params.value, data: params.data ?? "0x", account,
    pqPublicKey: params.publicKey, pqPrivateKey: params.privateKey, policyVersion: params.policyVersion,
  });
  const hash = await jsonRpc<Hex>(rpcUrl, "minerva_sendRawPQTransaction", [signed.rawTransaction]);
  const receipt = await waitReceipt(hash);
  if (receipt.status !== "0x1") fail(`${params.label}: transaction ${hash} reverted`);
  log(`${params.label}: ${hash} in block ${Number(receipt.blockNumber)}`);
  return hash;
}
async function expectRejected(params: { publicKey: Hex; privateKey: Hex; salt: Hex; policyVersion: number; label: string; account?: Hex }, pattern: RegExp) {
  const account = params.account ?? deriveMinervaPQAccountAddress(params.publicKey, params.salt);
  const signed = signMinervaPQTxV1({
    chainId, nonce: await nonceOf(account), gasTipCap: 1_000_000_000n, gasFeeCap: 2_000_000_000n, gas: 60_000n,
    factorySalt: params.salt, to: target, value: 1n, pqPublicKey: params.publicKey, pqPrivateKey: params.privateKey,
    policyVersion: params.policyVersion, account,
  });
  try {
    const hash = await jsonRpc<Hex>(rpcUrl, "minerva_sendRawPQTransaction", [signed.rawTransaction]);
    fail(`${params.label}: node accepted ${hash}; expected rejection matching ${pattern}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!pattern.test(message)) fail(`${params.label}: unexpected error "${message}"`);
    log(`${params.label}: rejected as expected ("${message}")`);
  }
}

// Actors: the prefunded devnet account funds a fresh account controlled by key A.
const funder = generateMLDSA65KeyPair(MINERVA_DEVNET_PQ_SEED);
const keyA = generateMLDSA65KeyPair();
const keyB = generateMLDSA65KeyPair();
const salt = ("0x" + Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("")) as Hex;
const account = deriveMinervaPQAccountAddress(keyA.publicKey, salt);
log(`chain ${chainId}, account ${account}, salt ${salt}`);

await sendNative({ ...funder, salt: MINERVA_ZERO_HASH, to: account, value: 2_000_000_000_000_000_000n, gas: 30_000n, policyVersion: 0, label: "fund counterfactual account" });

// Deploy through the canonical factory, paying gas natively from the counterfactual account (policy version 0).
await sendNative({
  ...keyA, salt, to: MINERVA_ACCOUNT_FACTORY, value: 0n, gas: 5_000_000n, policyVersion: 0, label: "self-deploy via factory (own gas)",
  data: encodeFunctionData({ abi: factoryAbi, functionName: "createAccount", args: [salt, keyA.publicKey] }),
});
const code = await jsonRpc<Hex>(rpcUrl, "eth_getCode", [account, "latest"]);
if (code === "0x") fail("account has no code after deployment");
let rec = await control(account);
if (!rec.deployed || !rec.exists || Number(rec.policyVersion) !== 0 || rec.commitment.toLowerCase() !== controlCommitment(keyA.publicKey)) {
  fail(`unexpected control record after deployment: ${JSON.stringify(rec)}`);
}
log(`control record v0 for key A (registry ${MINERVA_ACCOUNT_CONTROL_REGISTRY}), rule active: ${rec.controlRuleActive}`);

// Rotate to key B: inner authorization signed by key A, outer native envelope signed by key A at policy version 0.
const contractNonce = BigInt(decodeFunctionResult({ abi: accountAbi, functionName: "nonce", data: await call(account, encodeFunctionData({ abi: accountAbi, functionName: "nonce" })) }) as bigint);
const rotateMessage = decodeFunctionResult({
  abi: accountAbi, functionName: "rotateMessage",
  data: await call(account, encodeFunctionData({ abi: accountAbi, functionName: "rotateMessage", args: [contractNonce, keyB.publicKey] })),
}) as Hex;
const rotateSignature = signMLDSA65(rotateMessage, keyA.privateKey, { context: MINERVA_PQ_ACCOUNT_DOMAIN });
await sendNative({
  ...keyA, salt, to: account, value: 0n, gas: 2_000_000n, policyVersion: 0, label: "rotatePQKey to key B",
  data: encodeFunctionData({ abi: accountAbi, functionName: "rotatePQKey", args: [keyB.publicKey, contractNonce, rotateSignature] }),
});
rec = await control(account);
if (Number(rec.policyVersion) !== 1 || rec.commitment.toLowerCase() !== controlCommitment(keyB.publicKey)) {
  fail(`unexpected control record after rotation: ${JSON.stringify(rec)}`);
}
const onChainVersion = decodeFunctionResult({ abi: accountAbi, functionName: "policyVersion", data: await call(account, encodeFunctionData({ abi: accountAbi, functionName: "policyVersion" })) });
log(`control record v${Number(rec.policyVersion)} for key B; account.policyVersion() = ${onChainVersion}`);

// The rotated-out key must be refused at both policy versions; the new key must work at version 1.
await expectRejected({ ...keyA, salt, policyVersion: 0, label: "old key A, policy version 0" }, /not the account's current control key/);
await expectRejected({ ...keyA, salt, account, policyVersion: 1, label: "old key A, policy version 1" }, /not the account's current control key/);
await expectRejected({ ...keyB, salt, account, policyVersion: 2, label: "new key B, wrong policy version 2" }, /policy version/);
const before = await balanceOf(target);
await sendNative({ ...keyB, salt, account, to: target, value: 54_321n, gas: 60_000n, policyVersion: 1, label: "new key B, policy version 1, value transfer" });
if ((await balanceOf(target)) - before !== 54_321n) fail("value did not arrive from the rotated account");

log(`ok: rotation revoked key A on the native path; key B controls ${getAddress(account)}`);
