"use client";

import Link from "next/link";
import { endpoints } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { PROOF_KINDS } from "@/lib/proofs";
import { RPC_URL } from "@/lib/config";
import { formatInt } from "@/lib/format";
import { PageHead, Panel } from "@/components/Ui";

const EXACT_CLAIM = "Breaking ECDSA/secp256k1 alone cannot move default Minerva Account funds or control protocol/admin accounts.";

export default function ProofsPage() {
  const pq = useAsync(() => endpoints.proofs("pq-accounts"), []);
  const faucet = useAsync(() => endpoints.proofs("faucet"), []);
  const vaults = useAsync(() => endpoints.proofs("admin-vaults"), []);
  const counts: Record<string, string> = {
    "pq-accounts": pq.data ? `${formatInt((pq.data.accounts as unknown[]).length)} accounts` : pq.error ? "unavailable" : "…",
    faucet: faucet.data ? `${formatInt(faucet.data.claimCount as number)} claims` : faucet.error ? "unavailable" : "…",
    "admin-vaults": vaults.data ? `${formatInt((vaults.data.vaults as unknown[]).length)} vaults` : vaults.error ? "unavailable" : "…",
  };
  const claim = (pq.data?.exactClaim as string | undefined) ?? EXACT_CLAIM;
  return (
    <>
      <PageHead eyebrow="Proofs" title="Proof bundles" lede="Self-contained JSON bundles that let anyone check the post-quantum security claim of this testnet against raw chain data, offline, with the @minerva/proof-verifier package." />
      <div className="ex-note accent">
        <span className="ex-eyebrow">Exact claim</span>
        <p style={{ margin: "6px 0 0", fontSize: 16 }}>{claim}</p>
      </div>
      <section className="ex-grid-3">
        {PROOF_KINDS.map((k) => (
          <Panel key={k.kind} title={k.title} aside={<span className="ex-small dim">{counts[k.kind]}</span>}>
            <p className="ex-small" style={{ color: "var(--ink-2)" }}>{k.short}</p>
            <p className="ex-small dim">{k.explain}</p>
            <Link className="ex-btn" href={`/proofs/${k.kind}`}>
              Browse {k.subjectLabel}s
            </Link>
          </Panel>
        ))}
      </section>
      <Panel title="Verifying a bundle">
        <p className="ex-small" style={{ color: "var(--ink-2)" }}>
          Download any bundle with the button on its page (or append <span className="mono">?bundle=1</span> to the API URL), then run the verifier against a node you trust. It re-fetches every referenced block, transaction and receipt
          over JSON-RPC, checks the hashes, re-derives the PQ commitment, and reports whether the claim holds for that subject.
        </p>
        <pre className="ex-pre">pnpm --filter @minerva/proof-verifier verify ./bundle.json --rpc {RPC_URL}</pre>
      </Panel>
    </>
  );
}
