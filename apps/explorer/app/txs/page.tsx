"use client";

import { useState } from "react";
import { endpoints } from "@/lib/api";
import { usePaged } from "@/lib/hooks";
import { TxTable } from "@/components/Tables";
import { ErrorNote, PageHead, TableFoot } from "@/components/Ui";

const FILTERS: Array<{ id: string; label: string }> = [
  { id: "", label: "All" },
  { id: "pq", label: "Post-quantum (0x4d)" },
  { id: "legacy", label: "Legacy / EIP-1559" },
  { id: "failed", label: "Failed" },
  { id: "contract-creation", label: "Contract creation" },
  { id: "token", label: "Token transfers" },
];

export default function TxsPage() {
  const [filter, setFilter] = useState("");
  const page = usePaged((cursor) => endpoints.txs(25, cursor, filter || undefined), [filter]);
  return (
    <>
      <PageHead eyebrow="Transactions" title="Transactions" lede="Newest first. PQ marks a MinervaPQTxV1 transaction, authorized by an ML-DSA-65 signature instead of secp256k1." />
      <div className="ex-chips" role="group" aria-label="Filter transactions">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className="ex-chip" data-active={filter === f.id || undefined} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <ErrorNote error={page.error && page.items.length === 0 ? page.error : null} what="transactions" />
      <div className="ex-tablewrap">
        {page.loading && page.items.length === 0 ? <div className="ex-empty">Loading transactions…</div> : <TxTable items={page.items} emptyText={filter ? "No transactions match this filter yet." : "No transactions indexed yet."} />}
        <TableFoot shown={page.items.length} total={page.total} done={page.done} loading={page.loading} onMore={() => void page.loadMore()} error={page.items.length ? page.error : null} />
      </div>
    </>
  );
}
