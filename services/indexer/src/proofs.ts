// Proof bundles (PQ accounts, faucet claims, admin vaults). The bundle format is consumed by
// @minerva/proof-verifier and the explorer; it is unchanged from indexer v1.
import { config, network } from "./config.js";
import { stmt } from "./db.js";
import { isFaucetClaim } from "./decode.js";
import { normalizeAddress } from "./decode.js";

interface IndexedLog {
  id: string;
  type: string;
  address: string;
  blockNumber: number;
  transactionHash: string;
  transactionIndex?: number;
  logIndex: number;
  topics: string[];
  data: string;
  tags: string[];
  decoded?: Record<string, string>;
}

interface IndexedTransaction {
  hash: string;
  blockNumber: number;
  blockHash?: string;
  transactionIndex?: number;
  from?: string;
  to?: string | null;
  value?: string;
  input?: string;
  status?: string;
  gasUsed?: string;
  contractAddress?: string | null;
  tags: string[];
}

interface IndexedBlock {
  number: number;
  hash: string;
  parentHash?: string;
  timestamp?: string;
  miner?: string;
  transactionCount: number;
}

function hex(value: number | string | bigint | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  return `0x${BigInt(value).toString(16)}`;
}

function parse<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function toLog(row: Record<string, unknown>): IndexedLog {
  return {
    id: String(row.id),
    type: String(row.type),
    address: String(row.address),
    blockNumber: Number(row.block_number),
    transactionHash: String(row.tx_hash),
    transactionIndex: Number(row.tx_index),
    logIndex: Number(row.log_index),
    topics: [row.topic0, row.topic1, row.topic2, row.topic3].filter((t): t is string => typeof t === "string"),
    data: (row.data as string | null) ?? "0x",
    tags: parse<string[]>(row.tags as string | null, []),
    decoded: parse<Record<string, string> | undefined>(row.decoded as string | null, undefined),
  };
}

function toTx(row: Record<string, unknown> | undefined): IndexedTransaction | undefined {
  if (!row) return undefined;
  return {
    hash: String(row.hash),
    blockNumber: Number(row.block_number),
    blockHash: (row.block_hash as string | null) ?? undefined,
    transactionIndex: Number(row.tx_index),
    from: (row.from_addr as string | null) ?? undefined,
    to: row.to_addr as string | null,
    value: hex(row.value as string),
    input: (row.input as string | null) ?? "0x",
    status: row.status === null ? undefined : Number(row.status) === 0 ? "0x0" : "0x1",
    gasUsed: hex(row.gas_used as number | null),
    contractAddress: row.contract_address as string | null,
    tags: parse<string[]>(row.tags as string | null, []),
  };
}

function toBlock(row: Record<string, unknown> | undefined): IndexedBlock | undefined {
  if (!row) return undefined;
  return {
    number: Number(row.number),
    hash: String(row.hash),
    parentHash: (row.parent_hash as string | null) ?? undefined,
    timestamp: hex(row.timestamp as number),
    miner: (row.miner as string | null) ?? undefined,
    transactionCount: Number(row.tx_count),
  };
}

function eventsOfTypes(types: string[], limit = 5000): IndexedLog[] {
  const placeholders = types.map(() => "?").join(",");
  const rows = stmt(`SELECT * FROM logs WHERE type IN (${placeholders}) ORDER BY block_number DESC, log_index DESC LIMIT ?`).all(...types, limit) as Array<Record<string, unknown>>;
  return rows.map(toLog);
}

function txByHash(hash: string) {
  return toTx(stmt("SELECT * FROM transactions WHERE hash = ?").get(hash.toLowerCase()) as Record<string, unknown> | undefined);
}

function blockByNumber(number: number) {
  return toBlock(stmt("SELECT * FROM blocks WHERE number = ?").get(number) as Record<string, unknown> | undefined);
}

function now() {
  return new Date().toISOString();
}

function uniqueProofEvents(events: Array<IndexedLog | undefined>) {
  const seen = new Set<string>();
  const result: IndexedLog[] = [];
  for (const event of events) {
    if (!event || seen.has(event.id)) continue;
    seen.add(event.id);
    result.push(event);
  }
  return result;
}

function eventEvidence(event: IndexedLog) {
  const block = blockByNumber(event.blockNumber);
  return {
    id: event.id,
    type: event.type,
    emitter: event.address,
    blockNumber: event.blockNumber,
    blockHash: block?.hash,
    transactionHash: event.transactionHash,
    transactionIndex: event.transactionIndex,
    logIndex: event.logIndex,
    eventTopic: event.topics[0],
    topics: event.topics,
    data: event.data,
    decoded: event.decoded,
    tags: event.tags,
  };
}

function transactionEvidence(transaction: IndexedTransaction | undefined) {
  if (!transaction) return undefined;
  const block = blockByNumber(transaction.blockNumber);
  return {
    hash: transaction.hash,
    blockNumber: transaction.blockNumber,
    blockHash: transaction.blockHash ?? block?.hash,
    transactionIndex: transaction.transactionIndex,
    from: transaction.from,
    to: transaction.to,
    value: transaction.value,
    input: transaction.input,
    status: transaction.status,
    gasUsed: transaction.gasUsed,
    contractAddress: transaction.contractAddress,
    tags: transaction.tags,
  };
}

function blockEvidence(block: IndexedBlock | undefined) {
  if (!block) return undefined;
  return {
    number: block.number,
    hash: block.hash,
    parentHash: block.parentHash,
    timestamp: block.timestamp,
    miner: block.miner,
    transactionCount: block.transactionCount,
  };
}

function proofBundle(params: {
  proofType: string;
  subject: string;
  summary: Record<string, unknown>;
  events?: IndexedLog[];
  transactions?: Array<IndexedTransaction | undefined>;
  blocks?: Array<IndexedBlock | undefined>;
}) {
  const events = uniqueProofEvents(params.events ?? []);
  const eventTransactions = events.map((event) => txByHash(event.transactionHash));
  const allTransactions = [...(params.transactions ?? []), ...eventTransactions].filter(Boolean) as IndexedTransaction[];
  const transactions = [...new Map(allTransactions.map((transaction) => [transaction.hash, transaction])).values()];
  const blocks = [
    ...new Map(
      [...events.map((e) => blockByNumber(e.blockNumber)), ...transactions.map((t) => blockByNumber(t.blockNumber)), ...(params.blocks ?? [])]
        .filter(Boolean)
        .map((block) => [(block as IndexedBlock).number, block as IndexedBlock]),
    ).values(),
  ].sort((a, b) => a.number - b.number);

  return {
    proofBundleVersion: config.proofBundleVersion,
    generatedAt: now(),
    chain: { name: network.name, chainId: network.chainId, nativeCurrency: network.nativeCurrency },
    exactClaim: config.exactClaim,
    compatibilityBoundary: config.compatibilityBoundary,
    proofType: params.proofType,
    subject: params.subject,
    summary: params.summary,
    evidence: {
      blocks: blocks.map(blockEvidence),
      transactions: transactions.map(transactionEvidence),
      events: events.map(eventEvidence),
    },
  };
}

const PQ_CLAIM = "Default Minerva Accounts require ML-DSA authorization for executePQ and rotatePQKey.";

export function pqAccountProofs() {
  const accounts = new Map<
    string,
    { address: string; pqPublicKeyCommitment?: string; created?: IndexedLog; executions: IndexedLog[]; rotations: IndexedLog[]; actionCount: number; firstBlock?: number; lastBlock?: number }
  >();
  const account = (address: string | undefined) => {
    const normalized = normalizeAddress(address);
    if (!normalized) return undefined;
    const current = accounts.get(normalized) ?? { address: normalized, executions: [], rotations: [], actionCount: 0 };
    accounts.set(normalized, current);
    return current;
  };
  for (const event of eventsOfTypes(["AccountCreated", "ExecutedPQ", "PQKeyRotated"]).reverse()) {
    const address = event.type === "AccountCreated" ? event.decoded?.account : event.address;
    const proof = account(address);
    if (!proof) continue;
    proof.actionCount++;
    proof.firstBlock = proof.firstBlock === undefined ? event.blockNumber : Math.min(proof.firstBlock, event.blockNumber);
    proof.lastBlock = proof.lastBlock === undefined ? event.blockNumber : Math.max(proof.lastBlock, event.blockNumber);
    if (event.type === "AccountCreated") {
      proof.created = event;
      proof.pqPublicKeyCommitment = event.decoded?.pqPublicKeyCommitment;
    }
    if (event.type === "ExecutedPQ") proof.executions.push(event);
    if (event.type === "PQKeyRotated") {
      proof.rotations.push(event);
      proof.pqPublicKeyCommitment = event.decoded?.newPublicKeyCommitment ?? proof.pqPublicKeyCommitment;
    }
  }
  const byBlock = (a: IndexedLog, b: IndexedLog) => b.blockNumber - a.blockNumber || b.logIndex - a.logIndex;
  const list = [...accounts.values()]
    .map((proof) => ({ ...proof, executions: proof.executions.sort(byBlock), rotations: proof.rotations.sort(byBlock) }))
    .sort((a, b) => (b.lastBlock ?? -1) - (a.lastBlock ?? -1));
  return { exactClaim: config.exactClaim, claim: PQ_CLAIM, accounts: list };
}

export function pqAccountProof(address: string) {
  const normalized = normalizeAddress(address);
  if (!normalized) return undefined;
  return pqAccountProofs().accounts.find((proof) => proof.address === normalized);
}

export function pqAccountProofBundle(address: string) {
  const account = pqAccountProof(address);
  if (!account) return undefined;
  const events = uniqueProofEvents([account.created, ...account.executions, ...account.rotations]);
  return proofBundle({
    proofType: "pq-account",
    subject: account.address,
    summary: {
      account: account.address,
      pqPublicKeyCommitment: account.pqPublicKeyCommitment,
      created: Boolean(account.created),
      executePQCount: account.executions.length,
      rotationCount: account.rotations.length,
      pqRequired: true,
      ecdsaControl: false,
      claim: PQ_CLAIM,
    },
    events,
  });
}

function faucetClaimTransactions(): IndexedTransaction[] {
  const rows = stmt(
    `SELECT * FROM transactions WHERE from_addr = ? AND to_addr IS NOT NULL AND value <> '0' AND (input IS NULL OR input = '0x') AND (status IS NULL OR status <> 0) ORDER BY block_number DESC, tx_index DESC LIMIT 5000`,
  ).all(config.faucetAddress) as Array<Record<string, unknown>>;
  return rows.map((row) => toTx(row)!).filter((tx) => isFaucetClaim(tx));
}

export function faucetProofs() {
  const topUps = eventsOfTypes(["TreasuryTransferred"]).filter((event) => normalizeAddress(event.decoded?.target) === config.faucetAddress);
  const priorPoWRewardBlock = (claimBlockNumber: number) =>
    toBlock(stmt("SELECT * FROM blocks WHERE miner = ? AND number <= ? ORDER BY number DESC LIMIT 1").get(config.faucetAddress, claimBlockNumber) as Record<string, unknown> | undefined);
  const claims = faucetClaimTransactions().map((tx) => {
    const topUp = topUps.find((event) => event.blockNumber <= tx.blockNumber);
    const powRewardBlock = topUp ? undefined : priorPoWRewardBlock(tx.blockNumber);
    return {
      txHash: tx.hash,
      blockNumber: tx.blockNumber,
      recipient: tx.to,
      amountWei: tx.value,
      status: tx.status,
      hasPriorPQTreasuryTopUp: Boolean(topUp),
      hasPriorPoWMinerReward: Boolean(powRewardBlock),
      treasuryFundingSource: topUp ? "pq-admin-treasury-top-up" : powRewardBlock ? "pow-miner-rewards-to-pq-treasury" : "unproven",
      pqTreasuryTopUp: topUp,
      pqMinerRewardBlock: powRewardBlock,
    };
  });
  return {
    faucetAddress: config.faucetAddress,
    exactClaim: config.exactClaim,
    claimCount: claims.length,
    pqTreasuryTopUpCount: topUps.length,
    hasPQTreasuryTopUp: topUps.length > 0,
    boundary:
      "Faucet claims are native MinervaPQTxV1 transfers from the PQ faucet treasury; treasury funding can be proven by PQ-controlled MinervaAdminVault top-ups or PoW rewards mined directly to the PQ treasury.",
    claims,
    treasuryTopUps: topUps,
  };
}

export function faucetClaimProof(txHash: string) {
  const normalized = txHash.toLowerCase();
  return faucetProofs().claims.find((claim) => claim.txHash.toLowerCase() === normalized);
}

export function faucetClaimProofBundle(txHash: string) {
  const claim = faucetClaimProof(txHash);
  if (!claim) return undefined;
  const claimTx = txByHash(claim.txHash);
  return proofBundle({
    proofType: "faucet-claim",
    subject: claim.txHash,
    summary: {
      faucetAddress: config.faucetAddress,
      recipient: claim.recipient,
      amountWei: claim.amountWei,
      claimTransactionHash: claim.txHash,
      hasPriorPQTreasuryTopUp: claim.hasPriorPQTreasuryTopUp,
      hasPriorPoWMinerReward: claim.hasPriorPoWMinerReward,
      treasuryFundingSource: claim.treasuryFundingSource,
      minerEtherbase: config.faucetAddress,
      minerRewardBlockNumber: claim.pqMinerRewardBlock?.number,
      compatibilityMode: false,
      signerMode: "PQ Native",
      boundary: "Faucet claims are native MinervaPQTxV1 transfers; treasury funding evidence is PQ-admin top-up or PoW rewards to the PQ treasury.",
    },
    transactions: [claimTx],
    events: claim.pqTreasuryTopUp ? [claim.pqTreasuryTopUp] : [],
    blocks: claim.pqMinerRewardBlock ? [claim.pqMinerRewardBlock] : [],
  });
}

export function adminVaultProofs() {
  const vaults = new Map<string, { vault: string; controller?: string; actions: IndexedLog[]; actionCount: number; firstBlock?: number; lastBlock?: number; legacyEOAControl: false; boundary: string }>();
  for (const event of eventsOfTypes(["TreasuryReceived", "TreasuryTransferred", "PolicyRecorded"]).reverse()) {
    const vault = normalizeAddress(event.address);
    if (!vault) continue;
    const proof =
      vaults.get(vault) ??
      {
        vault,
        actions: [],
        actionCount: 0,
        legacyEOAControl: false as const,
        boundary: "Legacy EOA cannot control this vault directly; MinervaAdminVault privileged actions require the PQ controller account.",
      };
    proof.actions.push(event);
    proof.actionCount++;
    proof.firstBlock = proof.firstBlock === undefined ? event.blockNumber : Math.min(proof.firstBlock, event.blockNumber);
    proof.lastBlock = proof.lastBlock === undefined ? event.blockNumber : Math.max(proof.lastBlock, event.blockNumber);
    proof.controller = event.decoded?.controller ?? proof.controller;
    vaults.set(vault, proof);
  }
  return {
    exactClaim: config.exactClaim,
    boundary: "Legacy EOA cannot control this vault directly; acceptance verifies direct Legacy EOA policy calls revert before PQ-authorized actions succeed.",
    vaults: [...vaults.values()]
      .map((proof) => ({ ...proof, actions: proof.actions.sort((a, b) => b.blockNumber - a.blockNumber || b.logIndex - a.logIndex) }))
      .sort((a, b) => (b.lastBlock ?? -1) - (a.lastBlock ?? -1)),
  };
}

export function adminVaultProof(vaultAddress: string) {
  const normalized = normalizeAddress(vaultAddress);
  if (!normalized) return undefined;
  return adminVaultProofs().vaults.find((proof) => proof.vault === normalized);
}

export function adminVaultProofBundle(vaultAddress: string) {
  const vault = adminVaultProof(vaultAddress);
  if (!vault) return undefined;
  return proofBundle({
    proofType: "admin-vault",
    subject: vault.vault,
    summary: {
      vault: vault.vault,
      pqController: vault.controller,
      actionCount: vault.actionCount,
      hasPolicyRecorded: vault.actions.some((event) => event.type === "PolicyRecorded"),
      hasTreasuryTransferred: vault.actions.some((event) => event.type === "TreasuryTransferred"),
      legacyEOAControl: false,
      boundary: vault.boundary,
    },
    events: vault.actions,
  });
}
