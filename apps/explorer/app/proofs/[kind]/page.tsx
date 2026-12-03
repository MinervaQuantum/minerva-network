"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { endpoints } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { proofKind, type AdminVault, type FaucetClaim, type PqProofAccount } from "@/lib/proofs";
import { formatInt, toMrv, truncate } from "@/lib/format";
import { BlockLink, Hash } from "@/components/Hash";
import { Empty, ErrorNote, PageHead, Panel, Tag } from "@/components/Ui";

export default function ProofKindPage() {
  const params = useParams<{ kind: string }>();
  const meta = proofKind(params.kind);
  const state = useAsync(() => endpoints.proofs(params.kind), [params.kind]);
  if (!meta) {
    return (
      <>
        <PageHead eyebrow="Proofs" title="Unknown proof type" />
        <div className="ex-note bad">
          Known proof types are pq-accounts, faucet and admin-vaults. <Link href="/proofs">Back to proofs</Link>.
        </div>
      </>
    );
  }
  const data = state.data;
  return (
    <>
      <PageHead eyebrow="Proofs" title={meta.title} lede={meta.short} aside={<Link className="ex-btn ghost" href="/proofs">All proof types</Link>} />
      {data?.boundary || data?.claim ? <div className="ex-note">{String(data.boundary ?? data.claim)}</div> : null}
      <ErrorNote error={state.error && !data ? state.error : null} what="this proof list" />
      {!data && !state.error ? <Empty>Loading…</Empty> : null}
      {data && meta.kind === "pq-accounts" ? <PqList accounts={data.accounts as PqProofAccount[]} /> : null}
      {data && meta.kind === "faucet" ? <FaucetList data={data as unknown as { faucetAddress: string; claims: FaucetClaim[]; pqTreasuryTopUpCount: number; hasPQTreasuryTopUp: boolean }} /> : null}
      {data && meta.kind === "admin-vaults" ? <VaultList vaults={data.vaults as AdminVault[]} /> : null}
    </>
  );
}

function PqList({ accounts }: { accounts: PqProofAccount[] }) {
  if (accounts.length === 0) return <Empty>No PQ account has acted on chain yet.</Empty>;
  return (
    <div className="ex-tablewrap">
      <table className="ex-table">
        <thead>
          <tr>
            <th>Account</th>
            <th>Key commitment</th>
            <th>Created</th>
            <th className="num">executePQ</th>
            <th className="num">Rotations</th>
            <th className="num">First block</th>
            <th className="num">Last block</th>
            <th>Proof</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((a) => (
            <tr key={a.address}>
              <td data-label="Account"><Hash value={a.address} head={8} tail={6} /></td>
              <td data-label="Key commitment" className="mono" title={a.pqPublicKeyCommitment ?? ""}>{a.pqPublicKeyCommitment ? truncate(a.pqPublicKeyCommitment, 10, 6) : <span className="dim">unknown</span>}</td>
              <td data-label="Created">{a.created ? <Tag tone="ok">AccountCreated</Tag> : <span className="dim">not seen</span>}</td>
              <td className="num" data-label="executePQ">{formatInt(a.executions.length)}</td>
              <td className="num" data-label="Rotations">{formatInt(a.rotations.length)}</td>
              <td className="num" data-label="First block"><BlockLink number={a.firstBlock} /></td>
              <td className="num" data-label="Last block"><BlockLink number={a.lastBlock} /></td>
              <td data-label="Proof"><Link href={`/proofs/pq-accounts/${a.address}`}>Open proof</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FaucetList({ data }: { data: { faucetAddress: string; claims: FaucetClaim[]; pqTreasuryTopUpCount: number; hasPQTreasuryTopUp: boolean } }) {
  return (
    <>
      <Panel title="Treasury">
        <div className="ex-row" style={{ gap: 18, flexWrap: "wrap" }}>
          <span>
            <span className="ex-label">Faucet treasury</span>
            <Hash value={data.faucetAddress} full />
          </span>
          <span>
            <span className="ex-label">Claims</span>
            <strong>{formatInt(data.claims.length)}</strong>
          </span>
          <span>
            <span className="ex-label">PQ vault top-ups</span>
            <strong>{formatInt(data.pqTreasuryTopUpCount)}</strong>
          </span>
        </div>
      </Panel>
      {data.claims.length === 0 ? (
        <Empty>No faucet claim has been indexed yet.</Empty>
      ) : (
        <div className="ex-tablewrap">
          <table className="ex-table">
            <thead>
              <tr>
                <th>Claim</th>
                <th>Recipient</th>
                <th className="num">Amount</th>
                <th className="num">Block</th>
                <th>Status</th>
                <th>Treasury funding</th>
                <th>Proof</th>
              </tr>
            </thead>
            <tbody>
              {data.claims.map((c) => (
                <tr key={c.txHash}>
                  <td data-label="Claim"><Hash value={c.txHash} kind="tx" head={10} tail={6} /></td>
                  <td data-label="Recipient"><Hash value={c.recipient} head={8} tail={6} /></td>
                  <td className="num" data-label="Amount">{toMrv(BigInt(c.amountWei))} MRV</td>
                  <td className="num" data-label="Block"><BlockLink number={c.blockNumber} /></td>
                  <td data-label="Status">{c.status === "0x1" ? <Tag tone="ok">success</Tag> : <Tag tone="bad">failed</Tag>}</td>
                  <td data-label="Treasury funding">
                    <Tag tone={c.hasPriorPoWMinerReward || c.hasPriorPQTreasuryTopUp ? "ok" : "warn"}>{c.treasuryFundingSource.replace(/-/g, " ")}</Tag>
                  </td>
                  <td data-label="Proof"><Link href={`/proofs/faucet/${c.txHash}`}>Open proof</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function VaultList({ vaults }: { vaults: AdminVault[] }) {
  if (vaults.length === 0) return <Empty>No MinervaAdminVault has emitted a policy event on this network yet. The list fills in as soon as one does.</Empty>;
  return (
    <div className="ex-tablewrap">
      <table className="ex-table">
        <thead>
          <tr>
            <th>Vault</th>
            <th>Details</th>
            <th>Proof</th>
          </tr>
        </thead>
        <tbody>
          {vaults.map((v) => (
            <tr key={v.address}>
              <td data-label="Vault"><Hash value={v.address} head={8} tail={6} /></td>
              <td data-label="Details" className="mono ex-small">{JSON.stringify(Object.fromEntries(Object.entries(v).filter(([k, val]) => k !== "address" && typeof val !== "object")))}</td>
              <td data-label="Proof"><Link href={`/proofs/admin-vaults/${v.address}`}>Open proof</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
