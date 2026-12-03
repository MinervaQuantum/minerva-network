export type ProofKind = "pq-accounts" | "faucet" | "admin-vaults";

export const PROOF_KINDS: Array<{ kind: ProofKind; title: string; short: string; subjectLabel: string; explain: string }> = [
  {
    kind: "pq-accounts",
    title: "PQ account control",
    short: "Default Minerva Accounts require ML-DSA authorization for executePQ and rotatePQKey.",
    subjectLabel: "account",
    explain:
      "For each account the bundle gathers the AccountCreated event, every ExecutedPQ and KeyRotated event, and the blocks and transactions they sit in. A verifier recomputes the public key commitment and checks that no action was authorized by a secp256k1 signature.",
  },
  {
    kind: "faucet",
    title: "Faucet treasury",
    short: "Faucet claims are MinervaPQTxV1 transfers from a PQ treasury that was funded by PoW rewards or PQ-controlled vault top-ups.",
    subjectLabel: "claim transaction",
    explain:
      "For each faucet claim the bundle includes the claim transaction and receipt, and the first proof that the treasury held funds obtained without ECDSA: a block mined directly to the treasury, or a MinervaAdminVault top-up authorized by a PQ key.",
  },
  {
    kind: "admin-vaults",
    title: "Admin vaults",
    short: "Legacy EOAs cannot control a MinervaAdminVault; policy calls from them revert while PQ-authorized actions succeed.",
    subjectLabel: "vault",
    explain:
      "For each vault the bundle lists the policy events and the reverted legacy attempts, so a verifier can confirm the vault only ever changed state under PQ authorization.",
  },
];

export function proofKind(kind: string) {
  return PROOF_KINDS.find((k) => k.kind === kind);
}

export interface ProofBundle {
  proofBundleVersion: string;
  generatedAt: string;
  chain: { name: string; chainId: number; nativeCurrency: { symbol: string } };
  exactClaim: string;
  compatibilityBoundary: string;
  proofType: string;
  subject: string;
  summary: Record<string, unknown>;
  evidence: { blocks?: unknown[]; transactions?: unknown[]; events?: unknown[] } & Record<string, unknown>;
}

export interface PqProofAccount {
  address: string;
  executions: Array<{ transactionHash: string; blockNumber: number }>;
  rotations: Array<{ transactionHash: string; blockNumber: number }>;
  actionCount: number;
  firstBlock: number;
  lastBlock: number;
  created: { transactionHash: string; blockNumber: number } | null;
  pqPublicKeyCommitment: string | null;
}

export interface FaucetClaim {
  txHash: string;
  blockNumber: number;
  recipient: string;
  amountWei: string;
  status: string;
  hasPriorPQTreasuryTopUp: boolean;
  hasPriorPoWMinerReward: boolean;
  treasuryFundingSource: string;
  pqMinerRewardBlock?: { number: number; hash: string; miner: string } | null;
}

export interface AdminVault {
  address: string;
  [k: string]: unknown;
}
