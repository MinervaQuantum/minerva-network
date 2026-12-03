import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { config, labelFor } from "./config.js";
import { stmt } from "./db.js";
import { normalizeAddress } from "./decode.js";
import { rpc } from "./rpc.js";

const SOLC_LIST_URL = "https://binaries.soliditylang.org/bin/list.json";
const SOLC_BIN_URL = "https://binaries.soliditylang.org/bin/";
const MAX_INPUT_BYTES = 3 * 1024 * 1024;

interface SolcList {
  releases: Record<string, string>;
  latestRelease: string;
}

let listCache: { at: number; value: SolcList } | undefined;

export async function solcReleases(): Promise<SolcList> {
  if (listCache && Date.now() - listCache.at < 6 * 3600_000) return listCache.value;
  const cached = path.join(config.solcCacheDir, "list.json");
  try {
    const response = await fetch(SOLC_LIST_URL);
    if (!response.ok) throw new Error(`list.json http ${response.status}`);
    const value = (await response.json()) as SolcList;
    mkdirSync(config.solcCacheDir, { recursive: true });
    writeFileSync(cached, JSON.stringify(value));
    listCache = { at: Date.now(), value };
    return value;
  } catch (error) {
    if (existsSync(cached)) {
      const value = JSON.parse(readFileSync(cached, "utf8")) as SolcList;
      listCache = { at: Date.now(), value };
      return value;
    }
    throw error;
  }
}

/** Accepts "0.8.24", "v0.8.24", or a full "v0.8.24+commit.e11b9ed9" name; returns the local soljson path. */
export async function resolveSoljson(version: string): Promise<{ path: string; fullVersion: string }> {
  const trimmed = version.trim().replace(/^v/, "");
  const short = trimmed.split("+")[0]!;
  const list = await solcReleases();
  const file = list.releases[short];
  if (!file) throw new VerificationError(`unknown compiler version ${version}; use a release such as ${list.latestRelease}`);
  const fullVersion = file.replace(/^soljson-/, "").replace(/\.js$/, "");
  if (trimmed.includes("+") && `v${trimmed}` !== fullVersion && trimmed !== fullVersion) {
    throw new VerificationError(`compiler ${version} is not a release build; expected ${fullVersion}`);
  }
  mkdirSync(config.solcCacheDir, { recursive: true });
  const target = path.join(config.solcCacheDir, file);
  if (!existsSync(target)) {
    const response = await fetch(`${SOLC_BIN_URL}${file}`);
    if (!response.ok) throw new VerificationError(`could not download ${file}: http ${response.status}`);
    const body = Buffer.from(await response.arrayBuffer());
    writeFileSync(target, body);
  }
  return { path: target, fullVersion };
}

export class VerificationError extends Error {
  constructor(message: string, readonly details?: unknown) {
    super(message);
  }
}

function compile(soljsonPath: string, input: Record<string, unknown>): Promise<{ version: string; output: Record<string, unknown> }> {
  const workerUrl = new URL(import.meta.url.endsWith(".ts") ? "./verify-worker.ts" : "./verify-worker.js", import.meta.url);
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerUrl, { workerData: { soljsonPath, input } });
    const timer = setTimeout(() => {
      void worker.terminate();
      reject(new VerificationError("compilation timed out after 180 s"));
    }, 180_000);
    worker.once("message", (message: { ok: boolean; version?: string; output?: Record<string, unknown>; error?: string }) => {
      clearTimeout(timer);
      if (message.ok) resolve({ version: message.version!, output: message.output! });
      else reject(new VerificationError(`compiler failed: ${message.error}`));
    });
    worker.once("error", (error) => {
      clearTimeout(timer);
      reject(new VerificationError(`compiler worker error: ${error.message}`));
    });
  });
}

interface ImmutableReference {
  start: number;
  length: number;
}

function maskImmutables(code: string, references: Record<string, ImmutableReference[]> | undefined) {
  if (!references) return code;
  let masked = code;
  for (const refs of Object.values(references)) {
    for (const ref of refs) {
      const start = ref.start * 2;
      const length = ref.length * 2;
      if (start + length <= masked.length) masked = masked.slice(0, start) + "0".repeat(length) + masked.slice(start + length);
    }
  }
  return masked;
}

/** Strips a trailing CBOR metadata blob (last two bytes encode its length). */
function stripMetadata(code: string) {
  if (code.length < 4) return code;
  const length = parseInt(code.slice(-4), 16);
  if (!Number.isFinite(length) || length * 2 + 4 > code.length) return code;
  return code.slice(0, code.length - length * 2 - 4);
}

function firstDifference(a: string, b: string) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return Math.floor(i / 2);
  return n === a.length && n === b.length ? -1 : Math.floor(n / 2);
}

export interface VerifyRequest {
  address: string;
  compilerVersion: string;
  contractName: string;
  standardJsonInput: Record<string, unknown>;
  constructorArgs?: string;
}

export interface VerifyResult {
  address: string;
  name: string;
  sourcePath: string;
  compilerVersion: string;
  match: "full" | "partial";
  constructorArgs: string | null;
  runtimeBytecodeHash: string;
  verifiedAt: string;
  alreadyVerified?: boolean;
}

export async function verifyContract(request: VerifyRequest): Promise<VerifyResult> {
  const address = normalizeAddress(request.address);
  if (!address) throw new VerificationError("valid 0x address required");
  if (!request.compilerVersion) throw new VerificationError("compilerVersion required");
  if (!request.contractName) throw new VerificationError("contractName required (\"path/File.sol:Name\" or \"Name\")");
  const inputJson = JSON.stringify(request.standardJsonInput ?? {});
  if (inputJson.length > MAX_INPUT_BYTES) throw new VerificationError("standard JSON input exceeds 3 MiB");
  const input = JSON.parse(inputJson) as Record<string, unknown>;
  if (input.language !== "Solidity" || typeof input.sources !== "object") throw new VerificationError("standardJsonInput must be a Solidity standard JSON input with sources");

  const runtime = await rpc<string>("eth_getCode", [address, "latest"]);
  if (!runtime || runtime === "0x") throw new VerificationError("no code at this address");
  const onchain = runtime.slice(2).toLowerCase();

  const settings = { ...((input.settings as Record<string, unknown>) ?? {}) };
  settings.outputSelection = {
    "*": {
      "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object", "evm.deployedBytecode.immutableReferences", "metadata"],
    },
  };
  input.settings = settings;

  const { path: soljsonPath, fullVersion } = await resolveSoljson(request.compilerVersion);
  const { output } = await compile(soljsonPath, input);
  const errors = ((output.errors as Array<{ severity: string; formattedMessage?: string; message?: string }> | undefined) ?? []).filter((e) => e.severity === "error");
  if (errors.length > 0) throw new VerificationError("compilation failed", errors.map((e) => e.formattedMessage ?? e.message));

  const contracts = (output.contracts as Record<string, Record<string, { abi: unknown[]; evm: { bytecode: { object: string }; deployedBytecode: { object: string; immutableReferences?: Record<string, ImmutableReference[]> } }; metadata?: string }>> | undefined) ?? {};
  const [wantedPath, wantedName] = request.contractName.includes(":") ? request.contractName.split(":") : [undefined, request.contractName];
  const candidates: Array<{ path: string; name: string; artifact: (typeof contracts)[string][string] }> = [];
  for (const [sourcePath, byName] of Object.entries(contracts)) {
    for (const [name, artifact] of Object.entries(byName)) {
      if (name === wantedName && (!wantedPath || sourcePath === wantedPath)) candidates.push({ path: sourcePath, name, artifact });
    }
  }
  if (candidates.length === 0) throw new VerificationError(`contract ${request.contractName} not found in the compilation output`, Object.keys(contracts));

  let matched: { candidate: (typeof candidates)[number]; match: "full" | "partial" } | undefined;
  const diagnostics: unknown[] = [];
  for (const candidate of candidates) {
    const compiled = candidate.artifact.evm.deployedBytecode.object.toLowerCase();
    const refs = candidate.artifact.evm.deployedBytecode.immutableReferences;
    if (compiled.length === onchain.length && maskImmutables(compiled, refs) === maskImmutables(onchain, refs)) {
      matched = { candidate, match: "full" };
      break;
    }
    const strippedCompiled = stripMetadata(compiled);
    const strippedChain = stripMetadata(onchain);
    if (strippedCompiled.length === strippedChain.length && strippedCompiled.length > 0 && maskImmutables(strippedCompiled, refs) === maskImmutables(strippedChain, refs)) {
      matched = { candidate, match: "partial" };
      break;
    }
    diagnostics.push({
      contract: `${candidate.path}:${candidate.name}`,
      compiledBytes: compiled.length / 2,
      onchainBytes: onchain.length / 2,
      firstDifferenceAtByte: firstDifference(compiled, onchain),
    });
  }
  if (!matched) throw new VerificationError("deployed bytecode does not match the compiled contract", diagnostics);

  // Constructor arguments: the creation transaction input minus the creation bytecode when we indexed it.
  let constructorArgs: string | null = request.constructorArgs ? request.constructorArgs.replace(/^0x/, "") : null;
  const created = stmt("SELECT t.input FROM addresses a JOIN transactions t ON t.hash = a.creation_tx WHERE a.address = ?").get(address) as { input: string | null } | undefined;
  if (created?.input) {
    const creation = matched.candidate.artifact.evm.bytecode.object.toLowerCase();
    const txInput = created.input.slice(2).toLowerCase();
    if (creation.length > 0 && txInput.startsWith(stripMetadata(creation).slice(0, Math.min(creation.length, 2000)))) {
      constructorArgs = txInput.slice(creation.length);
    }
  }

  const verifiedAt = new Date().toISOString();
  const runtimeHash = `0x${createHash("sha256").update(Buffer.from(onchain, "hex")).digest("hex")}`;
  const sources = Object.fromEntries(Object.entries(input.sources as Record<string, { content?: string }>).map(([k, v]) => [k, { content: v.content ?? "" }]));
  const storedSettings = { ...settings };
  delete storedSettings.outputSelection;
  stmt(
    `INSERT INTO verified_contracts (address, name, source_path, compiler_version, evm_version, optimizer, optimizer_runs, match, abi, sources, settings, standard_json, constructor_args, runtime_bytecode_hash, verified_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(address) DO UPDATE SET name = excluded.name, source_path = excluded.source_path, compiler_version = excluded.compiler_version, evm_version = excluded.evm_version,
       optimizer = excluded.optimizer, optimizer_runs = excluded.optimizer_runs, match = excluded.match, abi = excluded.abi, sources = excluded.sources, settings = excluded.settings,
       standard_json = excluded.standard_json, constructor_args = excluded.constructor_args, runtime_bytecode_hash = excluded.runtime_bytecode_hash, verified_at = excluded.verified_at`,
  ).run(
    address,
    matched.candidate.name,
    matched.candidate.path,
    fullVersion,
    (settings.evmVersion as string | undefined) ?? null,
    (settings.optimizer as { enabled?: boolean } | undefined)?.enabled ? 1 : 0,
    (settings.optimizer as { runs?: number } | undefined)?.runs ?? null,
    matched.match,
    JSON.stringify(matched.candidate.artifact.abi ?? []),
    JSON.stringify(sources),
    JSON.stringify(storedSettings),
    JSON.stringify({ language: input.language, sources: input.sources, settings: storedSettings }),
    constructorArgs ? `0x${constructorArgs}` : null,
    runtimeHash,
    verifiedAt,
  );
  stmt(
    `INSERT INTO addresses (address, first_seen_block, last_seen_block, is_contract, name, tags) VALUES (?, 0, 0, 1, ?, '["contract","verified"]')
     ON CONFLICT(address) DO UPDATE SET is_contract = 1, name = COALESCE(addresses.name, excluded.name),
       tags = (SELECT json_group_array(DISTINCT value) FROM (SELECT value FROM json_each(addresses.tags) UNION SELECT value FROM json_each(excluded.tags)))`,
  ).run(address, labelFor(address) ?? matched.candidate.name);

  return {
    address,
    name: matched.candidate.name,
    sourcePath: matched.candidate.path,
    compilerVersion: fullVersion,
    match: matched.match,
    constructorArgs: constructorArgs ? `0x${constructorArgs}` : null,
    runtimeBytecodeHash: runtimeHash,
    verifiedAt,
  };
}

/** Re-checks a stored verification against the current on-chain code (contracts cannot change code, but a reorg could swap deployments). */
export async function verifiedCodeStillMatches(address: string): Promise<boolean> {
  const row = stmt("SELECT runtime_bytecode_hash FROM verified_contracts WHERE address = ?").get(address) as { runtime_bytecode_hash: string } | undefined;
  if (!row) return false;
  const runtime = await rpc<string>("eth_getCode", [address, "latest"]);
  const hash = `0x${createHash("sha256").update(Buffer.from(runtime.slice(2), "hex")).digest("hex")}`;
  return hash === row.runtime_bytecode_hash;
}
