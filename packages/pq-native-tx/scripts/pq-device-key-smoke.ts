// Live acceptance of Minerva device keys (Compatibility Specification 4.6):
// enrol a scoped device key, prove the node admits it only for zero-value
// self-calls, that the account enforces its scope (targets, value window,
// protected targets), and that revocation refuses it at consensus.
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
const otherTarget = "0x000000000000000000000000000000000000bEEF" as Hex;

const factoryAbi = parseAbi(["function createAccount(bytes32 salt, bytes pqPublicKey) returns (address)"]);
const accountAbi = parseAbi([
  "function enrollMessage(uint256 expectedNonce, bytes devicePublicKey, address[] targets, uint128 valueLimit, uint64 window, uint64 expiry) view returns (bytes)",
  "function enrollDeviceKey(bytes devicePublicKey, address[] targets, uint128 valueLimit, uint64 window, uint64 expiry, uint256 expectedNonce, bytes signature)",
  "function revokeMessage(uint256 expectedNonce, bytes32 commitment) view returns (bytes)",
  "function revokeDeviceKey(bytes32 commitment, uint256 expectedNonce, bytes signature)",
  "function executeNative(address target, uint256 value, bytes data) returns (bytes)",
  "function rotatePQKey(bytes newPQPublicKey, uint256 expectedNonce, bytes signature)",
  "function nonce() view returns (uint256)",
  "function policyVersion() view returns (uint32)",
  "function deviceScopes(bytes32 commitment) view returns (bool enrolled, bool active, bool anyTarget, uint64 expiry, uint64 window, uint64 windowStart, uint128 valueLimit, uint128 spent)",
]);

interface Control { deployed: boolean; exists: boolean; commitment: Hex; policyVersion: Hex }
interface DeviceKey { exists: boolean; active: boolean; algorithm: Hex; enrolledVersion: Hex; policyVersion: Hex }
interface Receipt { status: Hex; blockNumber: Hex; gasUsed: Hex }

function log(message: string) { console.log(`[minerva-device-key-smoke] ${message}`); }
function fail(message: string): never { console.error(`[minerva-device-key-smoke] FAIL: ${message}`); process.exit(1); }

async function nonceOf(address: Hex): Promise<bigint> {
  return BigInt(await jsonRpc<Hex>(rpcUrl, "eth_getTransactionCount", [address, "latest"]));
}
async function balanceOf(address: Hex): Promise<bigint> {
  return BigInt(await jsonRpc<Hex>(rpcUrl, "eth_getBalance", [address, "latest"]));
}
async function read<T>(to: Hex, functionName: any, args: readonly unknown[] = []): Promise<T> {
  const data = await jsonRpc<Hex>(rpcUrl, "eth_call", [{ to, data: encodeFunctionData({ abi: accountAbi, functionName, args } as any) }, "latest"]);
  return decodeFunctionResult({ abi: accountAbi, functionName, data } as any) as T;
}
async function control(address: Hex): Promise<Control> {
  return jsonRpc<Control>(rpcUrl, "minerva_getAccountControl", [address]);
}
async function deviceKey(address: Hex, commitment: Hex): Promise<DeviceKey> {
  return jsonRpc<DeviceKey>(rpcUrl, "minerva_getDeviceKey", [address, commitment]);
}
async function waitReceipt(hash: Hex): Promise<Receipt> {
  for (let i = 0; i < 90; i++) {
    const receipt = await jsonRpc<Receipt | null>(rpcUrl, "eth_getTransactionReceipt", [hash]);
    if (receipt) return receipt;
    await new Promise((r) => setTimeout(r, 1000));
  }
  fail(`timed out waiting for receipt ${hash}`);
}

interface Envelope {
  publicKey: Hex; privateKey: Hex; salt: Hex; account: Hex; policyVersion: number;
  to: Hex; value: bigint; data?: Hex; gas: bigint; label: string;
}
function sign(params: Envelope, nonce: bigint) {
  return signMinervaPQTxV1({
    chainId, nonce, gasTipCap: 1_000_000_000n, gasFeeCap: 2_000_000_000n, gas: params.gas,
    factorySalt: params.salt, to: params.to, value: params.value, data: params.data ?? "0x", account: params.account,
    pqPublicKey: params.publicKey, pqPrivateKey: params.privateKey, policyVersion: params.policyVersion,
  });
}
/** Submits and expects the transaction to be mined with the given status. */
async function submit(params: Envelope, expectStatus: "0x1" | "0x0" = "0x1"): Promise<Hex> {
  const signed = sign(params, await nonceOf(params.account));
  const hash = await jsonRpc<Hex>(rpcUrl, "minerva_sendRawPQTransaction", [signed.rawTransaction]);
  const receipt = await waitReceipt(hash);
  if (receipt.status !== expectStatus) fail(`${params.label}: transaction ${hash} status ${receipt.status}, expected ${expectStatus}`);
  log(`${params.label}: ${hash} in block ${Number(receipt.blockNumber)} (${expectStatus === "0x1" ? "ok" : "reverted as expected"}, gas ${Number(receipt.gasUsed)})`);
  return hash;
}
/** Submits and expects the node to refuse the transaction at admission. */
async function expectRejected(params: Envelope, pattern: RegExp) {
  const signed = sign(params, await nonceOf(params.account));
  try {
    const hash = await jsonRpc<Hex>(rpcUrl, "minerva_sendRawPQTransaction", [signed.rawTransaction]);
    fail(`${params.label}: node accepted ${hash}; expected rejection matching ${pattern}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!pattern.test(message)) fail(`${params.label}: unexpected error "${message}"`);
    log(`${params.label}: rejected as expected ("${message}")`);
  }
}
const executeNative = (to: Hex, value: bigint, data: Hex = "0x") =>
  encodeFunctionData({ abi: accountAbi, functionName: "executeNative", args: [to, value, data] });

// Actors: the prefunded devnet account funds a fresh account controlled by key A; D is a device key.
const funder = generateMLDSA65KeyPair(MINERVA_DEVNET_PQ_SEED);
const keyA = generateMLDSA65KeyPair();
const keyD = generateMLDSA65KeyPair();
const salt = ("0x" + Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("")) as Hex;
const account = deriveMinervaPQAccountAddress(keyA.publicKey, salt);
const deviceCommitment = controlCommitment(keyD.publicKey);
const A = { ...keyA, salt, account };
const D = { ...keyD, salt, account };
log(`chain ${chainId}, account ${account}, device key ${deviceCommitment}`);

const funderAccount = deriveMinervaPQAccountAddress(funder.publicKey, MINERVA_ZERO_HASH);
await submit({ ...funder, salt: MINERVA_ZERO_HASH, account: funderAccount, to: account, value: 2_000_000_000_000_000_000n, gas: 30_000n, policyVersion: 0, label: "fund counterfactual account" });
await submit({
  ...A, to: MINERVA_ACCOUNT_FACTORY, value: 0n, gas: 5_000_000n, policyVersion: 0, label: "self-deploy via factory (own gas)",
  data: encodeFunctionData({ abi: factoryAbi, functionName: "createAccount", args: [salt, keyA.publicKey] }),
});
let rec = await control(account);
if (!rec.deployed || !rec.exists || Number(rec.policyVersion) !== 0) fail(`unexpected control record after deployment: ${JSON.stringify(rec)}`);

// Enrol D: targets [target], 100000 wei per hour, no expiry. Inner authorization by key A, native envelope by key A at v0.
const valueLimit = 100_000n;
let contractNonce = await read<bigint>(account, "nonce");
const enrollMessage = await read<Hex>(account, "enrollMessage", [contractNonce, keyD.publicKey, [target], valueLimit, 3600n, 0n]);
const enrollSignature = signMLDSA65(enrollMessage, keyA.privateKey, { context: MINERVA_PQ_ACCOUNT_DOMAIN });
await submit({
  ...A, to: account, value: 0n, gas: 2_500_000n, policyVersion: 0, label: "enrollDeviceKey(D, [target], 100000 wei / hour)",
  data: encodeFunctionData({ abi: accountAbi, functionName: "enrollDeviceKey", args: [keyD.publicKey, [target], valueLimit, 3600n, 0n, contractNonce, enrollSignature] }),
});
rec = await control(account);
let dev = await deviceKey(account, deviceCommitment);
if (Number(rec.policyVersion) !== 1 || !dev.exists || !dev.active || Number(dev.policyVersion) !== 1 || Number(dev.enrolledVersion) !== 1) {
  fail(`unexpected records after enrolment: control ${JSON.stringify(rec)}, device ${JSON.stringify(dev)}`);
}
log(`control record v1 (registry ${MINERVA_ACCOUNT_CONTROL_REGISTRY}); device key active, enrolled at v1`);

// Consensus: a device key may only send zero-value calls to the account itself, at the current policy version.
await expectRejected({ ...D, to: target, value: 1n, gas: 60_000n, policyVersion: 1, label: "D direct value transfer" }, /zero-value calls to the account itself/);
await expectRejected({ ...D, to: otherTarget, value: 0n, data: "0xdeadbeef", gas: 60_000n, policyVersion: 1, label: "D call to another contract" }, /zero-value calls to the account itself/);
await expectRejected({ ...D, to: account, value: 1n, data: executeNative(target, 0n), gas: 200_000n, policyVersion: 1, label: "D self-call with value" }, /zero-value calls to the account itself/);
await expectRejected({ ...D, to: account, value: 0n, data: executeNative(target, 1n), gas: 200_000n, policyVersion: 2, label: "D at a wrong policy version" }, /policy version/);

// Account scope: inside the window and target list the device key spends; outside it the call reverts.
const before = await balanceOf(target);
await submit({ ...D, to: account, value: 0n, data: executeNative(target, 60_000n), gas: 300_000n, policyVersion: 1, label: "D executeNative(target, 60000 wei)" });
if ((await balanceOf(target)) - before !== 60_000n) fail("device key spend did not arrive");
await submit({ ...D, to: account, value: 0n, data: executeNative(target, 50_000n), gas: 200_000n, policyVersion: 1, label: "D executeNative(target, 50000 wei) over the window limit" }, "0x0");
await submit({ ...D, to: account, value: 0n, data: executeNative(otherTarget, 0n), gas: 200_000n, policyVersion: 1, label: "D executeNative(other target)" }, "0x0");
const rotateCall = encodeFunctionData({ abi: accountAbi, functionName: "rotatePQKey", args: [keyD.publicKey, 1n, "0x"] });
await submit({ ...D, to: account, value: 0n, data: executeNative(account, 0n, rotateCall), gas: 300_000n, policyVersion: 1, label: "D executeNative(account, rotatePQKey) protected target" }, "0x0");
await submit({ ...D, to: account, value: 0n, data: executeNative(MINERVA_ACCOUNT_CONTROL_REGISTRY, 0n), gas: 200_000n, policyVersion: 1, label: "D executeNative(registry) protected target" }, "0x0");
const rotateMessage = await read<Hex>(account, "revokeMessage", [1n, deviceCommitment]); // any control-signed message type signed by D must fail
await submit({
  ...D, to: account, value: 0n, gas: 2_000_000n, policyVersion: 1, label: "D rotatePQKey with its own signature",
  data: encodeFunctionData({ abi: accountAbi, functionName: "rotatePQKey", args: [keyD.publicKey, 1n, signMLDSA65(rotateMessage, keyD.privateKey, { context: MINERVA_PQ_ACCOUNT_DOMAIN })] }),
}, "0x0");
const scope = await read<readonly [boolean, boolean, boolean, bigint, bigint, bigint, bigint, bigint]>(account, "deviceScopes", [deviceCommitment]);
if (!scope[1] || scope[7] !== 60_000n) fail(`unexpected device scope state: ${JSON.stringify(scope, (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
if ((await read<bigint>(account, "policyVersion")) !== 1) fail("policy version changed by a device key");

// The control key is not bound by any scope and can use executeNative too.
await submit({ ...A, to: account, value: 0n, data: executeNative(otherTarget, 1_234n), gas: 200_000n, policyVersion: 1, label: "A executeNative(other target, 1234 wei) unrestricted" });

// Revoke D (control-signed, native envelope by A at v1): policy v2, device inactive, node refuses D.
contractNonce = await read<bigint>(account, "nonce");
const revokeMessage = await read<Hex>(account, "revokeMessage", [contractNonce, deviceCommitment]);
await submit({
  ...A, to: account, value: 0n, gas: 1_000_000n, policyVersion: 1, label: "revokeDeviceKey(D)",
  data: encodeFunctionData({ abi: accountAbi, functionName: "revokeDeviceKey", args: [deviceCommitment, contractNonce, signMLDSA65(revokeMessage, keyA.privateKey, { context: MINERVA_PQ_ACCOUNT_DOMAIN })] }),
});
rec = await control(account);
dev = await deviceKey(account, deviceCommitment);
if (Number(rec.policyVersion) !== 2 || !dev.exists || dev.active || Number(dev.policyVersion) !== 2) {
  fail(`unexpected records after revocation: control ${JSON.stringify(rec)}, device ${JSON.stringify(dev)}`);
}
await expectRejected({ ...D, to: account, value: 0n, data: executeNative(target, 1n), gas: 200_000n, policyVersion: 2, label: "revoked D" }, /revoked device key/);
await expectRejected({ ...D, to: account, value: 0n, data: executeNative(target, 1n), gas: 200_000n, policyVersion: 1, label: "revoked D at the old policy version" }, /revoked device key|policy version/);
await submit({ ...A, to: target, value: 777n, gas: 60_000n, policyVersion: 2, label: "A value transfer at v2" });

log(`ok: device key scoped by ${getAddress(account)} and revoked at consensus`);
