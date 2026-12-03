"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { endpoints, proofBundleUrl } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { proofKind, type ProofBundle } from "@/lib/proofs";
import { absoluteTime, formatInt, isAddress, isHash } from "@/lib/format";
import { Hash } from "@/components/Hash";
import { Empty, ErrorNote, KV, PageHead, Panel, Tag, Toggle } from "@/components/Ui";

function summaryValue(key: string, value: unknown) {
  if (typeof value === "boolean") return <Tag tone={value ? "ok" : key === "ecdsaControl" ? "ok" : "warn"}>{value ? "yes" : "no"}</Tag>;
  if (typeof value === "number") return formatInt(value);
  if (typeof value === "string") {
    if (isAddress(value)) return <Hash value={value} full />;
    if (isHash(value)) return <span className="mono break">{value}</span>;
    return value;
  }
  if (value === null || value === undefined) return <span className="dim">none</span>;
  return <pre className="ex-pre">{JSON.stringify(value, null, 2)}</pre>;
}

const LABELS: Record<string, string> = {
  account: "Account",
  pqPublicKeyCommitment: "PQ key commitment",
  created: "AccountCreated event found",
  executePQCount: "executePQ actions",
  rotationCount: "Key rotations",
  pqRequired: "PQ authorization required",
  ecdsaControl: "ECDSA control possible",
  claim: "Claim",
  txHash: "Claim transaction",
  recipient: "Recipient",
  amountWei: "Amount (wei)",
  treasuryFundingSource: "Treasury funding source",
  hasPriorPQTreasuryTopUp: "Prior PQ vault top-up",
  hasPriorPoWMinerReward: "Prior PoW reward to treasury",
};

export default function ProofPage() {
  const params = useParams<{ kind: string; subject: string }>();
  const subject = decodeURIComponent(params.subject).toLowerCase();
  const meta = proofKind(params.kind);
  const state = useAsync(() => endpoints.proof(params.kind, subject), [params.kind, subject]);
  const [raw, setRaw] = useState(false);
  const bundle = state.data?.bundle as ProofBundle | undefined;

  if (!meta) {
    return (
      <>
        <PageHead eyebrow="Proofs" title="Unknown proof type" />
        <div className="ex-note bad"><Link href="/proofs">Back to proofs</Link></div>
      </>
    );
  }
  const subjectLink = meta.kind === "faucet" ? `/tx/${subject}` : `/address/${subject}`;
  return (
    <>
      <PageHead
        eyebrow={`Proof · ${meta.title}`}
        title={<Hash value={subject} kind="none" full />}
        lede={meta.short}
        aside={
          <span className="ex-row">
            <Link className="ex-btn ghost" href={subjectLink}>Open the {meta.subjectLabel}</Link>
            <a className="ex-btn primary" href={proofBundleUrl(meta.kind, subject)} download={`minerva-proof-${meta.kind}-${subject}.json`}>
              Download bundle
            </a>
          </span>
        }
      />
      <ErrorNote error={state.error && !state.data ? state.error : null} what="this proof" />
      {!bundle && !state.error ? <Empty>Building the bundle…</Empty> : null}
      {bundle ? (
        <>
          <section className="ex-grid-2">
            <Panel title="What this bundle proves">
              <KV
                rows={[
                  ["Exact claim", <span>{bundle.exactClaim}</span>],
                  ["Compatibility boundary", <span className="ex-small" style={{ color: "var(--ink-2)" }}>{bundle.compatibilityBoundary}</span>],
                  ["Proof type", <span className="mono">{bundle.proofType}</span>],
                  ["Bundle version", <span className="mono">{bundle.proofBundleVersion}</span>],
                  ["Chain", `${bundle.chain.name} (${bundle.chain.chainId})`],
                  ["Generated", absoluteTime(bundle.generatedAt)],
                ]}
              />
              <p className="ex-small dim">{meta.explain}</p>
            </Panel>
            <Panel title="Summary">
              <KV rows={Object.entries(bundle.summary).map(([k, v]) => [LABELS[k] ?? k, summaryValue(k, v)] as [string, ReactNode])} />
            </Panel>
          </section>
          <Panel
            title="Evidence"
            aside={
              <span className="ex-row">
                <span className="ex-small dim">
                  {formatInt(bundle.evidence.blocks?.length ?? 0)} blocks · {formatInt(bundle.evidence.transactions?.length ?? 0)} transactions · {formatInt(bundle.evidence.events?.length ?? 0)} events
                </span>
                <Toggle open={raw} onToggle={() => setRaw((v) => !v)} labels={["Show raw JSON", "Hide raw JSON"]} />
              </span>
            }
          >
            <p className="ex-small" style={{ color: "var(--ink-2)" }}>
              Every block, transaction and receipt the claim depends on is embedded in the bundle, so a verifier can check it against any Minerva node without trusting this indexer.
            </p>
            {raw ? <pre className="ex-pre" style={{ maxHeight: 520, overflow: "auto" }}>{JSON.stringify(bundle, null, 2)}</pre> : null}
          </Panel>
        </>
      ) : null}
    </>
  );
}
