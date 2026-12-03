import http from "node:http";
import { config } from "./config.js";
import { knownFunctionNames, normalizeAddress } from "./decode.js";
import * as proofs from "./proofs.js";
import * as q from "./queries.js";
import { VerificationError, solcReleases, verifyContract } from "./verify.js";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "content-type",
};

function sendJson(response: http.ServerResponse, statusCode: number, payload: unknown, extra: Record<string, string> = {}) {
  response.writeHead(statusCode, { "content-type": "application/json", "cache-control": statusCode === 200 ? "public, max-age=2" : "no-store", ...CORS, ...extra });
  response.end(JSON.stringify(payload));
}

function sendProofBundle(response: http.ServerResponse, filename: string, payload: unknown) {
  response.writeHead(200, { "content-type": "application/json", "content-disposition": `attachment; filename="${filename}"`, ...CORS });
  response.end(JSON.stringify(payload, null, 2));
}

function notFound(response: http.ServerResponse, error = "not found") {
  sendJson(response, 404, { error });
}

function readBody(request: http.IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("payload too large"));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

// Verification is expensive (a solc run); keep it to a handful per client per hour.
const verifyBuckets = new Map<string, number[]>();
function allowVerify(ip: string) {
  const now = Date.now();
  const recent = (verifyBuckets.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= 20) return false;
  recent.push(now);
  verifyBuckets.set(ip, recent);
  return true;
}

type Params = Record<string, string>;
type Handler = (ctx: { url: URL; params: Params; request: http.IncomingMessage; response: http.ServerResponse }) => Promise<void> | void;

const routes: Array<{ method: string; pattern: RegExp; keys: string[]; handler: Handler }> = [];

function route(method: string, path: string, handler: Handler) {
  const keys: string[] = [];
  const pattern = new RegExp(
    `^${path
      .replace(/\/$/, "")
      .replace(/:(\w+)/g, (_, key: string) => {
        keys.push(key);
        return "([^/]+)";
      })}/?$`,
  );
  routes.push({ method, pattern, keys, handler });
}

const address = (value: string | undefined) => normalizeAddress(value);

// ----- status -----
route("GET", "/health", ({ response }) => sendJson(response, 200, q.status()));
route("GET", "/indexer/status", ({ response }) => sendJson(response, 200, q.status()));
route("GET", "/status", ({ response }) => sendJson(response, 200, q.status()));
route("GET", "/stats", ({ response }) => sendJson(response, 200, q.stats()));
route("GET", "/stats/daily", ({ url, response }) => sendJson(response, 200, q.dailyStats(q.clampLimit(url.searchParams.get("days"), 30, 400))));
route("GET", "/search", ({ url, response }) => sendJson(response, 200, q.search(url.searchParams.get("q") ?? "")));
route("GET", "/methods", ({ response }) => sendJson(response, 200, { selectors: knownFunctionNames() }));

// ----- blocks -----
route("GET", "/blocks", ({ url, response }) => {
  const before = url.searchParams.get("before") ?? url.searchParams.get("cursor");
  const page = q.listBlocks({ before: before ? Number(before) : undefined, limit: q.clampLimit(url.searchParams.get("limit"), 25) });
  sendJson(response, 200, { blocks: page.items, ...page });
});
route("GET", "/block/:id", ({ params, response }) => {
  const block = q.getBlock(params.id!);
  if (!block) return notFound(response, "block not indexed");
  sendJson(response, 200, { block });
});
route("GET", "/block/:id/txs", ({ params, response }) => {
  const block = q.getBlock(params.id!);
  if (!block) return notFound(response, "block not indexed");
  sendJson(response, 200, { items: block.transactions, nextCursor: null, total: block.transactions.length });
});

// ----- transactions -----
route("GET", "/txs", ({ url, response }) => {
  const type = url.searchParams.get("type") as "pq" | "legacy" | "failed" | "contract-creation" | "token" | null;
  sendJson(response, 200, q.listTransactions({ cursor: q.parseCursor(url.searchParams.get("cursor")), limit: q.clampLimit(url.searchParams.get("limit"), 25), type: type ?? undefined, method: url.searchParams.get("method") ?? undefined }));
});
route("GET", "/tx/:hash", ({ params, response }) => {
  if (!/^0x[0-9a-fA-F]{64}$/.test(params.hash!)) return sendJson(response, 400, { error: "valid transaction hash required" });
  const transaction = q.getTransaction(params.hash!);
  if (!transaction) return notFound(response, "transaction not indexed");
  sendJson(response, 200, { transaction });
});

// ----- events / logs -----
route("GET", "/events", ({ url, response }) => {
  const page = q.listEvents({ cursor: q.parseCursor(url.searchParams.get("cursor")), limit: q.clampLimit(url.searchParams.get("limit"), 25), type: url.searchParams.get("type") ?? undefined, address: address(url.searchParams.get("address") ?? undefined) });
  sendJson(response, 200, { events: page.items, ...page });
});

// ----- addresses -----
route("GET", "/addresses", ({ url, response }) => {
  const cursor = url.searchParams.get("cursor");
  sendJson(response, 200, q.listAddresses({ limit: q.clampLimit(url.searchParams.get("limit"), 25), cursor: cursor ? Number(cursor) : undefined, filter: (url.searchParams.get("filter") as "contracts" | "all" | null) ?? undefined }));
});
route("GET", "/address/:address", async ({ params, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  sendJson(response, 200, await q.legacyAddressActivity(addr));
});
route("GET", "/address/:address/assets", ({ params, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  sendJson(response, 200, q.addressAssets(addr));
});
route("GET", "/address/:address/txs", ({ params, url, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  sendJson(response, 200, q.listAddressTransactions(addr, { cursor: q.parseCursor(url.searchParams.get("cursor")), limit: q.clampLimit(url.searchParams.get("limit"), 25) }));
});
route("GET", "/address/:address/logs", ({ params, url, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  sendJson(response, 200, q.listAddressLogs(addr, { cursor: q.parseCursor(url.searchParams.get("cursor")), limit: q.clampLimit(url.searchParams.get("limit"), 25) }));
});
route("GET", "/address/:address/transfers", ({ params, url, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  sendJson(response, 200, q.listAddressTransfers(addr, { cursor: q.parseCursor(url.searchParams.get("cursor")), limit: q.clampLimit(url.searchParams.get("limit"), 25), contract: url.searchParams.get("contract") ?? undefined }));
});
route("GET", "/address/:address/tokens", ({ params, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  sendJson(response, 200, { items: q.addressTokenBalances(addr) });
});
route("GET", "/address/:address/live", async ({ params, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  sendJson(response, 200, await q.liveAddressState(addr), { "cache-control": "no-store" });
});

// ----- tokens -----
route("GET", "/tokens", ({ url, response }) => {
  const cursor = url.searchParams.get("cursor");
  sendJson(response, 200, q.listTokens({ limit: q.clampLimit(url.searchParams.get("limit"), 25), standard: url.searchParams.get("standard") ?? undefined, cursor: cursor ? Number(cursor) : undefined }));
});
route("GET", "/token/:address", ({ params, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  const token = q.getToken(addr);
  if (!token) return notFound(response, "token not indexed");
  sendJson(response, 200, { token });
});
route("GET", "/token/:address/holders", ({ params, url, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  const cursor = url.searchParams.get("cursor");
  sendJson(response, 200, q.listTokenHolders(addr, { limit: q.clampLimit(url.searchParams.get("limit"), 25), cursor: cursor ? Number(cursor) : undefined }));
});
route("GET", "/token/:address/transfers", ({ params, url, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  sendJson(response, 200, q.listTokenTransfers({ contract: addr, cursor: q.parseCursor(url.searchParams.get("cursor")), limit: q.clampLimit(url.searchParams.get("limit"), 25) }));
});
route("GET", "/transfers", ({ url, response }) => {
  sendJson(response, 200, q.listTokenTransfers({ cursor: q.parseCursor(url.searchParams.get("cursor")), limit: q.clampLimit(url.searchParams.get("limit"), 25) }));
});

// ----- PQ accounts -----
route("GET", "/accounts", ({ url, response }) => {
  const cursor = url.searchParams.get("cursor");
  sendJson(response, 200, q.listPqAccounts({ limit: q.clampLimit(url.searchParams.get("limit"), 25), cursor: cursor ? Number(cursor) : undefined }));
});
route("GET", "/accounts/:address", ({ params, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  const account = q.getPqAccount(addr);
  if (!account) return notFound(response, "PQ account not indexed");
  sendJson(response, 200, { account });
});

// ----- contracts & verification -----
route("GET", "/contracts", ({ url, response }) => {
  const cursor = url.searchParams.get("cursor");
  sendJson(response, 200, q.listContracts({ limit: q.clampLimit(url.searchParams.get("limit"), 25), cursor: cursor ? Number(cursor) : undefined }));
});
route("GET", "/contracts/verified", ({ url, response }) => {
  const cursor = url.searchParams.get("cursor");
  sendJson(response, 200, q.listVerified({ limit: q.clampLimit(url.searchParams.get("limit"), 25), cursor: cursor ? Number(cursor) : undefined }));
});
route("GET", "/contracts/compilers", async ({ response }) => {
  try {
    const list = await solcReleases();
    sendJson(response, 200, { latestRelease: list.latestRelease, releases: list.releases });
  } catch (error) {
    sendJson(response, 503, { error: error instanceof Error ? error.message : String(error) });
  }
});
route("GET", "/contracts/:address", async ({ params, url, response }) => {
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  const record = q.addressRecord(addr);
  const verified = q.getVerified(addr, url.searchParams.get("sources") !== "0");
  const live = await q.liveAddressState(addr);
  if (!record?.is_contract && !live.hasCode && !verified) return notFound(response, "no contract at this address");
  sendJson(response, 200, { contract: { ...q.mapAddress(record, addr), live, verified: verified ?? null } });
});
route("POST", "/contracts/:address/verify", async ({ params, request, response }) => {
  if (!config.verificationEnabled) return sendJson(response, 503, { error: "verification disabled" });
  const addr = address(params.address);
  if (!addr) return sendJson(response, 400, { error: "valid 0x address required" });
  const ip = (request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || request.socket.remoteAddress || "unknown";
  if (!allowVerify(ip)) return sendJson(response, 429, { error: "too many verification attempts; try again later" });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(await readBody(request, 4 * 1024 * 1024)) as Record<string, unknown>;
  } catch (error) {
    return sendJson(response, 400, { error: `invalid JSON body: ${error instanceof Error ? error.message : String(error)}` });
  }
  try {
    const result = await verifyContract({
      address: addr,
      compilerVersion: String(body.compilerVersion ?? ""),
      contractName: String(body.contractName ?? ""),
      standardJsonInput: (body.standardJsonInput as Record<string, unknown>) ?? {},
      constructorArgs: typeof body.constructorArgs === "string" ? body.constructorArgs : undefined,
    });
    q.invalidateTokenCache();
    sendJson(response, 200, { verified: result }, { "cache-control": "no-store" });
  } catch (error) {
    if (error instanceof VerificationError) return sendJson(response, 422, { error: error.message, details: error.details }, { "cache-control": "no-store" });
    console.error(`[minerva-indexer] verify ${addr}: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    sendJson(response, 500, { error: "verification failed" });
  }
});

// ----- proofs (legacy paths kept) -----
route("GET", "/proofs/pq-accounts", ({ response }) => sendJson(response, 200, proofs.pqAccountProofs()));
route("GET", "/proofs/pq-accounts/:address", ({ params, url, response }) => {
  const proof = proofs.pqAccountProof(params.address!);
  if (!proof) return notFound(response, "PQ account proof not indexed");
  const bundle = proofs.pqAccountProofBundle(params.address!);
  if (url.searchParams.get("bundle") === "1" && bundle) return sendProofBundle(response, `mrv-pq-account-${proof.address}.json`, bundle);
  sendJson(response, 200, { account: proof, bundle });
});
route("GET", "/proofs/faucet", ({ response }) => sendJson(response, 200, proofs.faucetProofs()));
route("GET", "/proofs/faucet/:txHash", ({ params, url, response }) => {
  const proof = proofs.faucetClaimProof(params.txHash!);
  if (!proof) return notFound(response, "faucet claim proof not indexed");
  const bundle = proofs.faucetClaimProofBundle(params.txHash!);
  if (url.searchParams.get("bundle") === "1" && bundle) return sendProofBundle(response, `mrv-faucet-claim-${proof.txHash}.json`, bundle);
  sendJson(response, 200, { claim: proof, bundle });
});
route("GET", "/proofs/admin-vaults", ({ response }) => sendJson(response, 200, proofs.adminVaultProofs()));
route("GET", "/proofs/admin-vaults/:vault", ({ params, url, response }) => {
  const proof = proofs.adminVaultProof(params.vault!);
  if (!proof) return notFound(response, "admin vault proof not indexed");
  const bundle = proofs.adminVaultProofBundle(params.vault!);
  if (url.searchParams.get("bundle") === "1" && bundle) return sendProofBundle(response, `mrv-admin-vault-${proof.vault}.json`, bundle);
  sendJson(response, 200, { vault: proof, bundle });
});

route("GET", "/", ({ response }) =>
  sendJson(response, 200, {
    service: "minerva-indexer",
    network: config.networkName,
    chainId: config.chainId,
    docs: "https://github.com/MinervaQuantum/minerva-network/blob/main/docs/explorer/indexer-api.md",
    endpoints: routes.filter((r) => r.method === "GET").map((r) => r.pattern.source.replace(/^\^|\/\?\$$/g, "").replace(/\(\[\^\/\]\+\)/g, ":param").replace(/\\\//g, "/")),
  }),
);

export function createServer() {
  return http.createServer(async (request, response) => {
    if (request.method === "OPTIONS") {
      response.writeHead(204, CORS);
      response.end();
      return;
    }
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    for (const candidate of routes) {
      if (candidate.method !== request.method) continue;
      const match = pathname.match(candidate.pattern);
      if (!match) continue;
      const params: Params = {};
      candidate.keys.forEach((key, index) => (params[key] = decodeURIComponent(match[index + 1] ?? "")));
      try {
        await candidate.handler({ url, params, request, response });
      } catch (error) {
        console.error(`[minerva-indexer] ${request.method} ${pathname}: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
        if (!response.headersSent) sendJson(response, 500, { error: "internal error" });
      }
      return;
    }
    if (request.method !== "GET" && request.method !== "POST") return sendJson(response, 405, { error: "method not allowed" });
    notFound(response);
  });
}
