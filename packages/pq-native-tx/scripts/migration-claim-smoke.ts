// Live acceptance of the migration reserve's one-way claim path and of the Minerva fee split:
// the devnet controller publishes a snapshot root, a recipient claims once, a second claim and a
// bad proof are refused, the ledger reconciles, and a block's coinbase receives the block reward
// plus the priority fee plus 30 % of the base fee (decision D8).
import { decodeFunctionResult, encodeAbiParameters, encodeFunctionData, keccak256, parseAbi, type Hex } from "viem";
import {
  MINERVA_DEVNET_PQ_SEED,
  MINERVA_MIGRATION_RESERVE,
  MINERVA_ZERO_HASH,
  deriveMinervaPQAccountAddress,
  generateMLDSA65KeyPair,
  jsonRpc,
  signMinervaPQTxV1,
} from "../src/index.js";

const rpcUrl = process.env.MINERVA_RPC_URL ?? "http://127.0.0.1:8545";
const chainId = Number(process.env.MINERVA_NETWORK_ID ?? "77137");
const reserveAbi = parseAbi([
  "function controller() view returns (address)",
  "function claimRoot() view returns (bytes32)",
  "function setClaimRoot(bytes32 root, uint256 allocated, uint64 deadline)",
  "function claim(address recipient, uint256 amount, bytes32[] proof)",
  "function ledger() view returns (uint256 reserve, uint256 allocated, uint256 claimed, uint256 outstanding, uint256 swept)",
  "function claimedLeaf(bytes32 leaf) view returns (bool)",
]);

function log(message: string) { console.log(`[minerva-migration-smoke] ${message}`); }
function fail(message: string): never { console.error(`[minerva-migration-smoke] FAIL: ${message}`); process.exit(1); }
async function call<T>(to: Hex, functionName: any, args: readonly unknown[] = []): Promise<T> {
  const data = await jsonRpc<Hex>(rpcUrl, "eth_call", [{ to, data: encodeFunctionData({ abi: reserveAbi, functionName, args } as any) }, "latest"]);
  return decodeFunctionResult({ abi: reserveAbi, functionName, data } as any) as T;
}
async function balanceOf(address: Hex, block: Hex | "latest" = "latest"): Promise<bigint> {
  return BigInt(await jsonRpc<Hex>(rpcUrl, "eth_getBalance", [address, block]));
}
async function nonceOf(address: Hex): Promise<bigint> {
  return BigInt(await jsonRpc<Hex>(rpcUrl, "eth_getTransactionCount", [address, "latest"]));
}
interface Receipt { status: Hex; blockNumber: Hex; gasUsed: Hex; effectiveGasPrice: Hex }
async function waitReceipt(hash: Hex): Promise<Receipt> {
  for (let i = 0; i < 90; i++) {
    const receipt = await jsonRpc<Receipt | null>(rpcUrl, "eth_getTransactionReceipt", [hash]);
    if (receipt) return receipt;
    await new Promise((r) => setTimeout(r, 1000));
  }
  fail(`timed out waiting for ${hash}`);
}
async function sendFromController(data: Hex, gas: bigint, label: string, expectStatus: "0x1" | "0x0" = "0x1"): Promise<Receipt> {
  const signed = signMinervaPQTxV1({
    chainId, nonce: await nonceOf(controllerAddress), gasTipCap: 1_000_000_000n, gasFeeCap: 2_000_000_000n, gas,
    factorySalt: MINERVA_ZERO_HASH, to: MINERVA_MIGRATION_RESERVE, value: 0n, data, account: controllerAddress,
    pqPublicKey: controller.publicKey, pqPrivateKey: controller.privateKey, policyVersion: 0,
  });
  const hash = await jsonRpc<Hex>(rpcUrl, "minerva_sendRawPQTransaction", [signed.rawTransaction]);
  const receipt = await waitReceipt(hash);
  if (receipt.status !== expectStatus) fail(`${label}: ${hash} status ${receipt.status}, expected ${expectStatus}`);
  log(`${label}: ${hash} in block ${Number(receipt.blockNumber)} (${expectStatus === "0x1" ? "ok" : "reverted as expected"})`);
  return receipt;
}

// Merkle tree with the contract's rules: leaf = keccak(keccak(abi.encode(recipient, amount))), sorted pairs.
const leaf = (recipient: Hex, amount: bigint) => keccak256(keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [recipient, amount])));
const pair = (a: Hex, b: Hex) => (a.toLowerCase() < b.toLowerCase() ? keccak256(`0x${a.slice(2)}${b.slice(2)}`) : keccak256(`0x${b.slice(2)}${a.slice(2)}`));
function tree(leaves: Hex[]): { root: Hex; proof: (index: number) => Hex[] } {
  const levels: Hex[][] = [leaves];
  while (levels[levels.length - 1].length > 1) {
    const prev = levels[levels.length - 1]; const next: Hex[] = [];
    for (let i = 0; i < prev.length; i += 2) next.push(i + 1 < prev.length ? pair(prev[i], prev[i + 1]) : prev[i]);
    levels.push(next);
  }
  return {
    root: levels[levels.length - 1][0],
    proof: (index) => {
      const out: Hex[] = []; let i = index;
      for (let level = 0; level < levels.length - 1; level++) {
        const sibling = i % 2 === 0 ? i + 1 : i - 1;
        if (sibling < levels[level].length) out.push(levels[level][sibling]);
        i = Math.floor(i / 2);
      }
      return out;
    },
  };
}

const controller = generateMLDSA65KeyPair(MINERVA_DEVNET_PQ_SEED);
const controllerAddress = deriveMinervaPQAccountAddress(controller.publicKey, MINERVA_ZERO_HASH);
const onChainController = await call<Hex>(MINERVA_MIGRATION_RESERVE, "controller");
if (onChainController.toLowerCase() !== controllerAddress.toLowerCase()) fail(`reserve controller is ${onChainController}, expected the devnet PQ account ${controllerAddress}`);
log(`reserve ${MINERVA_MIGRATION_RESERVE}, controller ${controllerAddress}`);

const recipients: Array<[Hex, bigint]> = [
  ["0x00000000000000000000000000000000000a11ce", 600_000_000_000_000_000_000n],
  ["0x0000000000000000000000000000000000000b0b", 300_000_000_000_000_000_000n],
  ["0x000000000000000000000000000000000000ca50", 100_000_000_000_000_000_000n],
];
const t = tree(recipients.map(([r, a]) => leaf(r, a)));
const allocated = recipients.reduce((sum, [, a]) => sum + a, 0n);
const existingRoot = await call<Hex>(MINERVA_MIGRATION_RESERVE, "claimRoot");
if (existingRoot !== MINERVA_ZERO_HASH) {
  log(`claim root already set (${existingRoot}); run on a fresh devnet to exercise setClaimRoot`);
} else {
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
  await sendFromController(encodeFunctionData({ abi: reserveAbi, functionName: "setClaimRoot", args: [t.root, allocated, deadline] }), 200_000n, "setClaimRoot (1,000 MRV allocated, 1 h window)");
  await sendFromController(encodeFunctionData({ abi: reserveAbi, functionName: "setClaimRoot", args: [t.root, allocated, deadline] }), 200_000n, "setClaimRoot again", "0x0");
}

// The root is set once per devnet, so each run claims the next unclaimed leaf; when every
// leaf is claimed the run proves re-claims are refused and reuses that block for the fee check.
const names = ["Alice", "Bob", "Carol"];
let index = -1;
for (let i = 0; i < recipients.length; i++) {
  if (!(await call<boolean>(MINERVA_MIGRATION_RESERVE, "claimedLeaf", [leaf(recipients[i][0], recipients[i][1])]))) { index = i; break; }
}
let claimReceipt: Receipt;
if (index >= 0) {
  const [who, amount] = recipients[index];
  const before = await balanceOf(who);
  const claimData = encodeFunctionData({ abi: reserveAbi, functionName: "claim", args: [who, amount, t.proof(index)] });
  claimReceipt = await sendFromController(claimData, 200_000n, `claim for ${names[index]} (submitted by the controller, paid to ${names[index]})`);
  if ((await balanceOf(who)) - before !== amount) fail(`${names[index]} did not receive the claimed amount`);
  await sendFromController(claimData, 200_000n, `claim for ${names[index]} again`, "0x0");
  await sendFromController(encodeFunctionData({ abi: reserveAbi, functionName: "claim", args: [who, amount + 1n, t.proof(index)] }), 200_000n, "claim with a wrong amount", "0x0");
  const other = (index + 1) % recipients.length;
  await sendFromController(encodeFunctionData({ abi: reserveAbi, functionName: "claim", args: [recipients[other][0], recipients[other][1], t.proof(index)] }), 200_000n, `claim for ${names[other]} with ${names[index]}'s proof`, "0x0");
} else {
  log("every leaf of this devnet's snapshot is already claimed; proving re-claims stay refused");
  claimReceipt = await sendFromController(encodeFunctionData({ abi: reserveAbi, functionName: "claim", args: [recipients[0][0], recipients[0][1], t.proof(0)] }), 200_000n, "claim for Alice again", "0x0");
}
const ledger = await call<readonly [bigint, bigint, bigint, bigint, bigint]>(MINERVA_MIGRATION_RESERVE, "ledger");
if (ledger[2] === 0n || ledger[1] - ledger[2] !== ledger[3]) fail(`ledger does not reconcile: ${ledger.map(String).join(", ")}`);
log(`ledger: reserve ${ledger[0] / 10n ** 18n} MRV, allocated ${ledger[1] / 10n ** 18n}, claimed ${ledger[2] / 10n ** 18n}, outstanding ${ledger[3] / 10n ** 18n}`);

// Fee split (D8): coinbase delta over the claim block = block reward + tip*gas + 30 % of baseFee*gas for that block's transactions.
const blockNumber = Number(claimReceipt.blockNumber);
const block = await jsonRpc<{ miner: Hex; baseFeePerGas: Hex; transactions: Hex[] }>(rpcUrl, "eth_getBlockByNumber", [claimReceipt.blockNumber, false]);
// On the single-node devnet the miner is usually the devnet account that also sent the
// transactions, so its own gas payments and transferred value are netted out.
let expectedFees = 0n;
let minerOutflow = 0n;
let burned = 0n;
for (const hash of block.transactions) {
  const r = await jsonRpc<Receipt & { from: Hex; to: Hex | null }>(rpcUrl, "eth_getTransactionReceipt", [hash]);
  const tx = await jsonRpc<{ from: Hex; to: Hex | null; value: Hex }>(rpcUrl, "eth_getTransactionByHash", [hash]);
  const gasUsed = BigInt(r.gasUsed); const price = BigInt(r.effectiveGasPrice); const baseFee = BigInt(block.baseFeePerGas);
  const minerShare = (gasUsed * baseFee * 3000n) / 10_000n;
  expectedFees += gasUsed * (price - baseFee) + minerShare;
  burned += gasUsed * baseFee - minerShare;
  if (tx.from.toLowerCase() === block.miner.toLowerCase()) minerOutflow += gasUsed * price + BigInt(tx.value);
  if (tx.to && tx.to.toLowerCase() === block.miner.toLowerCase()) minerOutflow -= BigInt(tx.value);
}
const prev = `0x${(blockNumber - 1).toString(16)}` as Hex;
const minerDelta = (await balanceOf(block.miner, claimReceipt.blockNumber)) - (await balanceOf(block.miner, prev));
const blockReward = 10n ** 18n; // devnet era 0: 1 MRV
if (minerDelta !== blockReward + expectedFees - minerOutflow) {
  fail(`coinbase delta ${minerDelta} wei, expected reward ${blockReward} + fees ${expectedFees} (tip + 30 % base fee) - own outflow ${minerOutflow}`);
}
log(`fee split ok: block ${blockNumber} paid the miner ${blockReward} + ${expectedFees} wei (priority fees + 30 % of base fees); ${burned} wei of base fee burned`);
log("ok");
