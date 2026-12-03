"use client";

import Link from "next/link";
import { endpoints } from "@/lib/api";
import { usePaged } from "@/lib/hooks";
import { formatInt } from "@/lib/format";
import { BlockLink, Hash } from "@/components/Hash";
import { Empty, ErrorNote, PageHead, TableFoot, Tag } from "@/components/Ui";

export default function ContractsPage() {
  const page = usePaged((cursor) => endpoints.contracts(25, cursor), []);
  return (
    <>
      <PageHead
        eyebrow="Contracts"
        title="Contracts"
        lede="Contracts created on chain or seen emitting events. Verified means the Solidity source was recompiled and matched the deployed bytecode."
        aside={<Link className="ex-btn primary" href="/verify">Verify a contract</Link>}
      />
      <ErrorNote error={page.error && page.items.length === 0 ? page.error : null} what="contracts" />
      <div className="ex-tablewrap">
        {page.loading && page.items.length === 0 ? (
          <div className="ex-empty">Loading contracts…</div>
        ) : page.items.length === 0 ? (
          <Empty>No contracts indexed yet.</Empty>
        ) : (
          <table className="ex-table">
            <thead>
              <tr>
                <th>Contract</th>
                <th>Name</th>
                <th>Verification</th>
                <th>Creator</th>
                <th className="num">Created at</th>
                <th className="num">Txs</th>
                <th className="num">Events</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((c) => (
                <tr key={c.address}>
                  <td data-label="Contract"><Hash value={c.address} head={8} tail={6} /></td>
                  <td data-label="Name">
                    <span className="ex-row" style={{ gap: 6 }}>
                      {c.label ?? c.verified?.name ?? <span className="dim">unknown</span>}
                      {c.token ? <Link href={`/token/${c.address}`}><Tag>{c.token.standard.toUpperCase()}{c.token.symbol ? ` · ${c.token.symbol}` : ""}</Tag></Link> : null}
                    </span>
                  </td>
                  <td data-label="Verification">
                    {c.verified ? <span className="ex-pill ok"><i className="ex-dot" /> {c.verified.match} match</span> : <Link href={`/verify?address=${c.address}`} className="ex-small">Not verified · submit source</Link>}
                  </td>
                  <td data-label="Creator">{c.creator ? <Hash value={c.creator} head={6} tail={4} copy={false} /> : <span className="dim">genesis</span>}</td>
                  <td className="num" data-label="Created at">{c.creationBlock !== null ? <BlockLink number={c.creationBlock} /> : <span className="dim">genesis</span>}</td>
                  <td className="num" data-label="Txs">{formatInt(c.txCount)}</td>
                  <td className="num" data-label="Events">{formatInt(c.logCount)}</td>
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
