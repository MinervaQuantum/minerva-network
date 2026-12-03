"use client";

import { endpoints } from "@/lib/api";
import { usePaged } from "@/lib/hooks";
import { formatInt, truncate } from "@/lib/format";
import { BlockLink, Hash } from "@/components/Hash";
import { Empty, ErrorNote, PageHead, TableFoot, Tag } from "@/components/Ui";

export default function AccountsPage() {
  const page = usePaged((cursor) => endpoints.accounts(25, cursor), []);
  return (
    <>
      <PageHead
        eyebrow="PQ accounts"
        title="Post-quantum accounts"
        lede="Addresses that have signed a MinervaPQTxV1 transaction with an ML-DSA-65 key, or had a MinervaAccount created for them. The commitment is keccak256 of the public key currently in control."
      />
      <ErrorNote error={page.error && page.items.length === 0 ? page.error : null} what="PQ accounts" />
      <div className="ex-tablewrap">
        {page.loading && page.items.length === 0 ? (
          <div className="ex-empty">Loading accounts…</div>
        ) : page.items.length === 0 ? (
          <Empty>No post-quantum account has been seen yet.</Empty>
        ) : (
          <table className="ex-table">
            <thead>
              <tr>
                <th>Account</th>
                <th>Algorithm</th>
                <th>Key commitment</th>
                <th className="num">PQ txs</th>
                <th className="num">executePQ</th>
                <th className="num">Rotations</th>
                <th className="num">Policy</th>
                <th className="num">Last activity</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((a) => (
                <tr key={a.address}>
                  <td data-label="Account"><Hash value={a.address} label={a.label} head={8} tail={6} /></td>
                  <td data-label="Algorithm"><Tag tone="accent">{a.algorithmLabel ?? "unknown"}</Tag></td>
                  <td data-label="Key commitment" className="mono" title={a.pqPublicKeyCommitment ?? ""}>{a.pqPublicKeyCommitment ? truncate(a.pqPublicKeyCommitment, 10, 6) : <span className="dim">unknown</span>}</td>
                  <td className="num" data-label="PQ txs">{formatInt(a.pqTransactionCount)}</td>
                  <td className="num" data-label="executePQ">{formatInt(a.executePQCount)}</td>
                  <td className="num" data-label="Rotations">{formatInt(a.rotationCount)}</td>
                  <td className="num" data-label="Policy">v{a.policyVersion ?? 0}</td>
                  <td className="num" data-label="Last activity"><BlockLink number={a.lastBlock} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <TableFoot shown={page.items.length} total={page.total} done={page.done} loading={page.loading} onMore={() => void page.loadMore()} error={page.items.length ? page.error : null} />
      </div>
    </>
  );
}
