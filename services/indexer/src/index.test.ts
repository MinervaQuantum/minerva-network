// Integration test: a fake JSON-RPC node with four blocks (legacy transfer + ERC-20 mint, a
// MinervaPQTxV1 call that creates a PQ account, a contract creation with an ERC-721 mint), synced
// into an in-memory SQLite store and read back through the HTTP API, then a reorg of the head block.
import assert from "node:assert/strict";
import http from "node:http";
import { encodeAbiParameters, keccak256, toHex } from "viem";

const rpcPort = 18748;
const apiPort = 18749;
process.env.MINERVA_NETWORK = "minerva-devnet";
process.env.MINERVA_RPC_URL = `http://127.0.0.1:${rpcPort}`;
process.env.MINERVA_INDEXER_PORT = String(apiPort);
process.env.MINERVA_INDEXER_DATA_DIR = "/tmp/minerva-indexer-test-unused";
process.env.MINERVA_INDEXER_VERIFY = "0";
process.env.MINERVA_FAUCET_ADDRESS = "0x00000000000000000000000000000000000000fa";

const { openDatabase } = await import("./db.js");
const { createServer } = await import("./server.js");
const { syncOnce, refreshSyncStateFromDb } = await import("./sync.js");

const A = "0x1111111111111111111111111111111111111111";
const B = "0x2222222222222222222222222222222222222222";
const PQ = "0x3333333333333333333333333333333333333333";
const TOKEN = "0x4444444444444444444444444444444444444444";
const FACTORY = "0x0000000000000000000000000000000000000203";
const NFT = "0x5555555555555555555555555555555555555555";
const FAUCET = process.env.MINERVA_FAUCET_ADDRESS;
const ZERO32 = `0x${"0".repeat(64)}`;
const pad = (address: string) => `0x${address.slice(2).padStart(64, "0")}`;
const word = (n: bigint | number) => `0x${BigInt(n).toString(16).padStart(64, "0")}`;
const hash = (seed: string) => keccak256(toHex(seed));
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
// Noon UTC of the current day keeps all four blocks inside one day of /stats/daily.
const BASE_TIMESTAMP = Math.floor(Date.now() / 1000 / 86_400) * 86_400 + 43_200;
const ACCOUNT_CREATED = "0x934abbffb6906db60a85b076f1e41da9667dfa53c7724f4fe2333298d7b1db8c";

interface Chain {
  blocks: Array<Record<string, unknown>>;
  receipts: Record<string, Record<string, unknown>>;
}

function makeChain(headVariant: "a" | "b"): Chain {
  const txLegacy = { hash: hash("tx1"), from: FAUCET, to: A, value: toHex(10n ** 18n), nonce: "0x0", input: "0x", gas: "0x5208", gasPrice: "0x3b9aca00", type: "0x0", transactionIndex: "0x0" };
  const txMint = { hash: hash("tx2"), from: A, to: TOKEN, value: "0x0", nonce: "0x0", input: `0x40c10f19${pad(A).slice(2)}${word(500n).slice(2)}`, gas: "0x10000", gasPrice: "0x3b9aca00", type: "0x2", transactionIndex: "0x1" };
  const txPq = {
    hash: hash("tx3"),
    from: PQ,
    to: FACTORY,
    value: "0x0",
    nonce: "0x0",
    input: "0xf8a59370" + "00".repeat(32),
    gas: "0x20000",
    gasPrice: "0x3b9aca07",
    maxFeePerGas: "0x77359400",
    maxPriorityFeePerGas: "0x3b9aca00",
    type: "0x4d",
    transactionIndex: "0x0",
    account: PQ,
    factorySalt: ZERO32,
    pqAlgorithm: "0x1",
    pqPublicKey: `0x${"ab".repeat(1952)}`,
    policyVersion: "0x0",
    pqSignature: `0x${"cd".repeat(3309)}`,
  };
  const txCreate = { hash: hash(`tx4${headVariant}`), from: B, to: null, value: "0x0", nonce: "0x0", input: "0x6080604052", gas: "0x30000", gasPrice: "0x3b9aca00", type: "0x2", transactionIndex: "0x0" };
  const blockHash = (n: number, variant = "a") => hash(`block${n}${variant}`);
  const base = (n: number, txs: unknown[], variant = "a") => ({
    number: toHex(n),
    hash: blockHash(n, variant),
    parentHash: n === 0 ? ZERO32 : blockHash(n - 1),
    timestamp: toHex(BASE_TIMESTAMP + n * 11),
    miner: FAUCET,
    difficulty: "0x100000",
    totalDifficulty: toHex(0x100000 * (n + 1)),
    gasLimit: "0x1c9c380",
    gasUsed: toHex(txs.length * 50_000),
    baseFeePerGas: "0xa",
    size: "0x222",
    nonce: "0x0000000000000001",
    extraData: "0x",
    transactions: txs,
  });
  const blocks = [base(0, []), base(1, [txLegacy, txMint]), base(2, [txPq]), base(3, [txCreate], headVariant)];
  const receipt = (tx: { hash: string; from: string; to: string | null; transactionIndex: string }, n: number, logs: unknown[], contractAddress: string | null = null, variant = "a") => ({
    transactionHash: tx.hash,
    transactionIndex: tx.transactionIndex,
    blockHash: blockHash(n, variant),
    blockNumber: toHex(n),
    from: tx.from,
    to: tx.to,
    contractAddress,
    status: "0x1",
    gasUsed: "0xc350",
    effectiveGasPrice: "0x3b9aca00",
    logs: logs.map((log, i) => ({ ...(log as object), blockNumber: toHex(n), transactionHash: tx.hash, transactionIndex: tx.transactionIndex, logIndex: toHex(i), blockHash: blockHash(n, variant) })),
  });
  const receipts: Chain["receipts"] = {
    [txLegacy.hash]: receipt(txLegacy, 1, []),
    [txMint.hash]: receipt(txMint, 1, [{ address: TOKEN, topics: [TRANSFER, pad("0x" + "0".repeat(40)), pad(A)], data: word(500n) }]),
    [txPq.hash]: receipt(txPq, 2, [{ address: FACTORY, topics: [ACCOUNT_CREATED, pad(PQ), hash("commitment")], data: ZERO32 }]),
    [txCreate.hash]: receipt(txCreate, 3, [{ address: NFT, topics: [TRANSFER, pad("0x" + "0".repeat(40)), pad(B), word(7n)], data: "0x" }], NFT, headVariant),
  };
  return { blocks, receipts };
}

let chain = makeChain("a");
const metadataAnswers: Record<string, string> = {
  "0x06fdde03": encodeAbiParameters([{ type: "string" }], ["Minerva Test Token"]),
  "0x95d89b41": encodeAbiParameters([{ type: "string" }], ["MTT"]),
  "0x313ce567": encodeAbiParameters([{ type: "uint8" }], [18]),
  "0x18160ddd": encodeAbiParameters([{ type: "uint256" }], [500n]),
};

function handle(call: { id: number; method: string; params: unknown[] }) {
  const result = (() => {
    switch (call.method) {
      case "eth_blockNumber":
        return toHex(chain.blocks.length - 1);
      case "eth_getBlockByNumber": {
        const n = Number(BigInt(call.params[0] as string));
        const block = chain.blocks[n];
        if (!block) return null;
        return call.params[1] ? block : { ...block, transactions: (block.transactions as Array<{ hash: string }>).map((t) => t.hash) };
      }
      case "eth_getTransactionReceipt":
        return chain.receipts[call.params[0] as string] ?? null;
      case "eth_call": {
        const { to, data } = call.params[0] as { to: string; data: string };
        if (to === TOKEN) return metadataAnswers[data.slice(0, 10)] ?? "0x";
        return "0x";
      }
      case "eth_getBalance":
        return "0xde0b6b3a7640000";
      case "eth_getCode":
        return [TOKEN, NFT, FACTORY].includes((call.params[0] as string).toLowerCase()) ? "0x6001" : "0x";
      case "eth_getTransactionCount":
        return "0x1";
      case "minerva_getAccountControl":
        return { account: call.params[0], exists: (call.params[0] as string).toLowerCase() === PQ, deployed: false, commitment: hash("commitment"), algorithm: "0x1", policyVersion: "0x0", controlRuleActive: true };
      default:
        throw new Error(`unsupported ${call.method}`);
    }
  })();
  return { jsonrpc: "2.0", id: call.id, result };
}

const rpcServer = http.createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    const payload = JSON.parse(body) as { id: number; method: string; params: unknown[] } | Array<{ id: number; method: string; params: unknown[] }>;
    const answer = Array.isArray(payload) ? payload.map(handle) : handle(payload);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(answer));
  });
});
await new Promise<void>((resolve) => rpcServer.listen(rpcPort, resolve));

openDatabase(":memory:");
refreshSyncStateFromDb();
const api = createServer();
await new Promise<void>((resolve) => api.listen(apiPort, resolve));

async function get<T = Record<string, unknown>>(path: string): Promise<{ status: number; body: T }> {
  const response = await fetch(`http://127.0.0.1:${apiPort}${path}`);
  return { status: response.status, body: (await response.json()) as T };
}

try {
  const first = await syncOnce();
  assert.equal(first.indexed, 4);

  const status = await get("/status");
  assert.equal(status.body.lastIndexedBlock, 3);
  assert.equal(status.body.transactionCount, 4);
  assert.equal(status.body.eventCount, 3);

  const blocks = await get<{ items: Array<{ number: number; burnedWei: string; minerFeeWei: string; transactionCount: number }> }>("/blocks?limit=2");
  assert.equal(blocks.body.items.length, 2);
  assert.equal(blocks.body.items[0]!.number, 3);
  // 100 000 gas * 10 wei base fee = 1 000 000 wei, 70 % burned.
  const block1 = await get<{ block: { burnedWei: string; minerFeeWei: string; transactions: unknown[] } }>("/block/1");
  assert.equal(block1.body.block.burnedWei, "700000");
  assert.equal(block1.body.block.minerFeeWei, "300000");
  assert.equal(block1.body.block.transactions.length, 2);

  const pqTx = await get<{ transaction: Record<string, any> }>(`/tx/${hash("tx3")}`);
  assert.equal(pqTx.body.transaction.typeLabel, "MinervaPQTxV1");
  assert.equal(pqTx.body.transaction.pq.algorithmLabel, "ML-DSA-65");
  assert.equal(pqTx.body.transaction.pq.publicKeyBytes, 1952);
  assert.equal(pqTx.body.transaction.pq.signatureBytes, 3309);
  assert.equal(pqTx.body.transaction.pq.publicKey.length, 2 + 1952 * 2);
  assert.ok(pqTx.body.transaction.tags.includes("pq-tx"));
  assert.ok(pqTx.body.transaction.tags.includes("minerva-account-create"));
  assert.equal(pqTx.body.transaction.logs[0].type, "AccountCreated");
  assert.equal(pqTx.body.transaction.logs[0].decoded.account, PQ);

  const pqList = await get<{ items: Array<Record<string, any>>; total: number }>("/txs?type=pq");
  assert.equal(pqList.body.items.length, 1);

  const faucet = await get<{ transactions: Array<Record<string, any>>; live: Record<string, any>; txCount: number }>(`/address/${A}`);
  assert.equal(faucet.body.txCount, 2);
  assert.equal(faucet.body.live.balanceWei, (10n ** 18n).toString());
  const claimTx = faucet.body.transactions.find((t) => t.hash === hash("tx1"))!;
  assert.ok(claimTx.tags.includes("faucet-claim"));
  assert.equal(claimTx.status, "0x1");

  const assets = await get<{ erc20: Array<Record<string, any>> }>(`/address/${A}/assets`);
  assert.equal(assets.body.erc20[0]!.contract, TOKEN);
  assert.equal(assets.body.erc20[0]!.balance, "500");
  assert.equal(assets.body.erc20[0]!.symbol, "MTT");

  const token = await get<{ token: Record<string, any> }>(`/token/${TOKEN}`);
  assert.equal(token.body.token.name, "Minerva Test Token");
  assert.equal(token.body.token.decimals, 18);
  assert.equal(token.body.token.totalSupply, "500");
  assert.equal(token.body.token.holderCount, 1);
  const holders = await get<{ items: Array<Record<string, any>> }>(`/token/${TOKEN}/holders`);
  assert.equal(holders.body.items[0]!.holder, A);
  assert.equal(holders.body.items[0]!.balance, "500");

  const nft = await get<{ token: Record<string, any> }>(`/token/${NFT}`);
  assert.equal(nft.body.token.standard, "erc721");
  const nftAssets = await get<{ erc721: Array<Record<string, any>> }>(`/address/${B}/assets`);
  assert.deepEqual(nftAssets.body.erc721[0]!.tokenIds, ["7"]);

  const contracts = await get<{ items: Array<Record<string, any>> }>("/contracts");
  const created = contracts.body.items.find((c) => c.address === NFT)!;
  assert.equal(created.creator, B);
  assert.equal(created.creationBlock, 3);

  const accounts = await get<{ items: Array<Record<string, any>>; total: number }>("/accounts");
  assert.equal(accounts.body.total, 1);
  assert.equal(accounts.body.items[0]!.address, PQ);
  assert.equal(accounts.body.items[0]!.pqTransactionCount, 1);
  assert.equal(accounts.body.items[0]!.createdBlock, 2);

  const search = await get<{ results: Array<Record<string, any>> }>("/search?q=MTT");
  assert.equal(search.body.results[0]!.type, "token");
  const searchBlock = await get<{ results: Array<Record<string, any>> }>("/search?q=2");
  assert.equal(searchBlock.body.results[0]!.type, "block");
  const searchTx = await get<{ results: Array<Record<string, any>> }>(`/search?q=${hash("tx3")}`);
  assert.equal(searchTx.body.results[0]!.type, "transaction");

  const stats = await get<{ totals: Record<string, any>; recent: Record<string, any> }>("/stats");
  assert.equal(stats.body.totals.transactions, 4);
  assert.equal(stats.body.totals.pqTransactions, 1);
  assert.equal(stats.body.totals.burnedWei, String(700000 + 350000 + 350000));
  assert.equal(stats.body.recent.avgBlockTimeSeconds, 11);
  const daily = await get<{ days: Array<Record<string, any>> }>("/stats/daily?days=4000");
  assert.equal(daily.body.days.length, 1);
  assert.equal(daily.body.days[0]!.transactions, 4);

  const proofs = await get<{ accounts: Array<Record<string, any>> }>("/proofs/pq-accounts");
  assert.equal(proofs.body.accounts[0]!.address, PQ);
  const bundle = await get<Record<string, any>>(`/proofs/pq-accounts/${PQ}?bundle=1`);
  assert.equal(bundle.body.proofBundleVersion, "minerva-devnet-proof-v1");
  assert.equal(bundle.body.evidence.events.length, 1);
  const faucetProofs = await get<{ claims: Array<Record<string, any>> }>("/proofs/faucet");
  assert.equal(faucetProofs.body.claims.length, 1);
  assert.equal(faucetProofs.body.claims[0]!.treasuryFundingSource, "pow-miner-rewards-to-pq-treasury");

  // Reorg: the head block is replaced by a variant with a different hash and creation tx.
  chain = makeChain("b");
  const second = await syncOnce();
  assert.equal(second.indexed, 1);
  const head = await get<{ block: { hash: string; transactionHashes: string[] } }>("/block/3");
  assert.equal(head.body.block.hash, hash("block3b"));
  assert.equal(head.body.block.transactionHashes[0], hash("tx4b"));
  const gone = await get(`/tx/${hash("tx4a")}`);
  assert.equal(gone.status, 404);
  const afterStatus = await get("/status");
  assert.equal(afterStatus.body.reorgs, 1);
  assert.equal(afterStatus.body.transactionCount, 4);
  const nftAgain = await get<{ erc721: Array<Record<string, any>> }>(`/address/${B}/assets`);
  assert.deepEqual(nftAgain.body.erc721[0]!.tokenIds, ["7"]);
  const holdersAgain = await get<{ items: Array<Record<string, any>> }>(`/token/${TOKEN}/holders`);
  assert.equal(holdersAgain.body.items[0]!.balance, "500");

  console.log("@minerva/indexer tests passed");
} finally {
  api.close();
  rpcServer.close();
}
