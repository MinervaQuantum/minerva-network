import assert from "node:assert/strict";
import {
  MINERVA_DEVNET_PQ_SEED,
  MINERVA_TESTNET_RPC_URL,
  MINERVA_ZERO_HASH,
  controlCommitment,
  createPQAccount,
  createMinervaClient,
  getMrvBalance,
  minervaDevnet,
  minervaMainnet,
  minervaTestnet,
  sendPQTransaction,
  signPQTransaction,
  type Hex,
} from "./index.js";

const calls: Array<{ method: string; params: unknown[] }> = [];
const fetchMock = (async (_url: string | URL | Request, init?: RequestInit) => {
  const payload = JSON.parse(String(init?.body ?? "{}")) as { method: string; params?: unknown[] };
  calls.push({ method: payload.method, params: payload.params ?? [] });
  const resultByMethod: Record<string, unknown> = {
    eth_chainId: "0x12d52",
    eth_blockNumber: "0x2a",
    eth_getBalance: "0xde0b6b3a7640000",
    eth_getTransactionCount: "0x7",
    eth_getCode: "0x6000",
    eth_call: "0x01",
    eth_estimateGas: "0x5208",
    eth_getTransactionReceipt: null,
    minerva_getAccountSecurityMode: { mode: "PQ Native" },
    minerva_getAccountReadiness: { ready: true },
    minerva_getSmartAccountDeploymentState: { deployed: true },
    minerva_getMiningStatus: { mining: true },
    minerva_getDifficulty: "0x100",
    minerva_getHashrate: "0x200",
    minerva_sendRawPQTransaction: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    minerva_getDeviceKey: { exists: false, active: false, policyVersion: "0x0" },
    minerva_getAccountControl: {
      account: "0x1A5B7E5aD719877ff97764c38aFAc1121E9ee3d7",
      blockNumber: "0x2a",
      controlRuleActive: true,
      deployed: true,
      exists: true,
      commitment: controlCommitment(account.publicKey),
      algorithm: "0x1",
      policyVersion: "0x3",
    },
  };
  return {
    ok: true,
    status: 200,
    async json() {
      return { jsonrpc: "2.0", id: 1, result: resultByMethod[payload.method] };
    },
  } as Response;
}) as typeof fetch;

const account = createPQAccount({ seed: MINERVA_DEVNET_PQ_SEED, factorySalt: MINERVA_ZERO_HASH });
assert.equal(account.address, "0x1A5B7E5aD719877ff97764c38aFAc1121E9ee3d7");

const client = createMinervaClient({
  network: minervaTestnet,
  rpcUrl: "https://testnet.minervachain.org/rpc",
  fetch: fetchMock,
});

assert.equal(client.network.chainId, 77138);
assert.equal(client.rpcUrl, "https://testnet.minervachain.org/rpc");
assert.equal(createMinervaClient({ networkName: "devnet", fetch: fetchMock }).network.chainId, minervaDevnet.chainId);
assert.equal(createMinervaClient({ networkName: "testnet", fetch: fetchMock }).rpcUrl, MINERVA_TESTNET_RPC_URL);
assert.equal(createMinervaClient({ network: minervaMainnet, fetch: fetchMock }).rpcUrl, "https://mainnet.minervachain.org/rpc");
assert.equal(createMinervaClient({ networkName: "mainnet", fetch: fetchMock }).network.chainId, 77139);
assert.equal(createMinervaClient({ networkName: "minerva-mainnet", fetch: fetchMock }).network.chainId, 77139);
assert.equal(createMinervaClient({ networkName: "minerva-devnet", fetch: fetchMock }).network.chainId, 77137);
assert.equal(await client.getChainId(), 77138);
assert.equal(await client.assertChainId(), 77138);
assert.equal(await client.getBlockNumber(), 42n);
assert.equal(await getMrvBalance(client, account.address), 1_000_000_000_000_000_000n);
assert.equal(await client.getTransactionCount(account.address), 7n);
assert.equal(await client.getCode(account.address), "0x6000");
assert.equal(await client.call({ to: account.address, data: "0x" }), "0x01");
assert.equal(await client.estimateGas({ to: account.address, value: 1n }), 21_000n);
assert.deepEqual(await client.getAccountSecurityMode(account.address), { mode: "PQ Native" });
assert.deepEqual(await client.getAccountReadiness(account.address), { ready: true });
assert.deepEqual(await client.getSmartAccountDeploymentState(account.address), { deployed: true });
assert.deepEqual(await client.getMiningStatus(), { mining: true });
assert.equal(await client.getDifficulty(), "0x100");
assert.equal(await client.getHashrate(), "0x200");

const signed = signPQTransaction(client, {
  nonce: 0,
  gasTipCap: 1,
  gasFeeCap: 2,
  gas: 21_000,
  to: "0x000000000000000000000000000000000000dEaD" as Hex,
  value: 1,
  pqPublicKey: account.publicKey,
  pqPrivateKey: account.privateKey,
});
assert.equal(signed.transaction.chainId, 77138);
assert.equal(signed.rawTransaction.startsWith("0x4d"), true);
assert.equal(signed.transaction.policyVersion, 0);

const sent = await sendPQTransaction(client, {
  nonce: 1,
  gasTipCap: 1,
  gasFeeCap: 2,
  gas: 21_000,
  to: "0x000000000000000000000000000000000000dEaD" as Hex,
  value: 1,
  pqPublicKey: account.publicKey,
  pqPrivateKey: account.privateKey,
});
assert.equal(sent.transactionHash, "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
// policyVersion was resolved from the node's control record (0x3) before signing.
assert.equal(sent.transaction.policyVersion, 3);
assert.equal(calls.some((call) => call.method === "minerva_getAccountControl"), true);
assert.equal(calls.some((call) => call.method === "minerva_sendRawPQTransaction"), true);

// A rotated-out key is refused before anything is sent.
const other = createPQAccount({ factorySalt: MINERVA_ZERO_HASH });
await assert.rejects(
  sendPQTransaction(client, {
    nonce: 2,
    gasTipCap: 1,
    gasFeeCap: 2,
    gas: 21_000,
    to: "0x000000000000000000000000000000000000dEaD" as Hex,
    value: 1,
    pqPublicKey: other.publicKey,
    pqPrivateKey: other.privateKey,
  }),
  /rotated out/,
);

console.log("@minervaquantum/sdk tests passed");
