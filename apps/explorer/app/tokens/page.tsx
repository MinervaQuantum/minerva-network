"use client";

import Link from "next/link";
import { useState } from "react";
import { endpoints } from "@/lib/api";
import { usePaged } from "@/lib/hooks";
import { formatInt, toUnits } from "@/lib/format";
import { BlockLink, Hash } from "@/components/Hash";
import { Empty, ErrorNote, PageHead, TableFoot, Tag } from "@/components/Ui";

const STANDARDS = [
  { id: "", label: "All" },
  { id: "erc20", label: "ERC-20" },
  { id: "erc721", label: "ERC-721" },
  { id: "erc1155", label: "ERC-1155" },
];

export default function TokensPage() {
  const [standard, setStandard] = useState("");
  const page = usePaged((cursor) => endpoints.tokens(25, cursor, standard || undefined), [standard]);
  return (
    <>
      <PageHead eyebrow="Tokens" title="Tokens" lede="Contracts that emitted ERC-20, ERC-721 or ERC-1155 Transfer events. Balances and holder counts are derived from those events; supply is read from the contract." />
      <div className="ex-chips" role="group" aria-label="Filter by standard">
        {STANDARDS.map((s) => (
          <button key={s.id} type="button" className="ex-chip" data-active={standard === s.id || undefined} onClick={() => setStandard(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      <ErrorNote error={page.error && page.items.length === 0 ? page.error : null} what="tokens" />
      <div className="ex-tablewrap">
        {page.loading && page.items.length === 0 ? (
          <div className="ex-empty">Loading tokens…</div>
        ) : page.items.length === 0 ? (
          <Empty>No tokens indexed{standard ? " for this standard" : ""} yet.</Empty>
        ) : (
          <table className="ex-table">
            <thead>
              <tr>
                <th>Token</th>
                <th>Standard</th>
                <th>Contract</th>
                <th className="num">Total supply</th>
                <th className="num">Holders</th>
                <th className="num">Transfers</th>
                <th className="num">Last activity</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((token) => (
                <tr key={token.address}>
                  <td data-label="Token">
                    <Link href={`/token/${token.address}`}>{token.name ?? token.symbol ?? "Unnamed token"}</Link>
                    {token.symbol ? <span className="dim"> ({token.symbol})</span> : null}
                  </td>
                  <td data-label="Standard"><Tag>{token.standard.toUpperCase()}</Tag></td>
                  <td data-label="Contract"><Hash value={token.address} head={8} tail={6} /></td>
                  <td className="num" data-label="Total supply">{token.standard === "erc20" ? (token.totalSupply ? toUnits(token.totalSupply, token.decimals) : "n/a") : <span className="dim">-</span>}</td>
                  <td className="num" data-label="Holders">{formatInt(token.holderCount)}</td>
                  <td className="num" data-label="Transfers">{formatInt(token.transferCount)}</td>
                  <td className="num" data-label="Last activity"><BlockLink number={token.lastBlock} /></td>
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
