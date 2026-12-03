"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { endpoints } from "@/lib/api";
import { useAsync, usePaged } from "@/lib/hooks";
import { formatInt, percent, toUnits } from "@/lib/format";
import { BlockLink, Hash } from "@/components/Hash";
import { TransferTable } from "@/components/Tables";
import { Empty, ErrorNote, KV, PageHead, Panel, TableFoot, Tabs, Tag } from "@/components/Ui";

export default function TokenPage() {
  const params = useParams<{ address: string }>();
  const address = decodeURIComponent(params.address).toLowerCase();
  const state = useAsync(() => endpoints.token(address), [address], 30_000);
  const holders = usePaged((cursor) => endpoints.holders(address, 25, cursor), [address]);
  const transfers = usePaged((cursor) => endpoints.tokenTransfers(address, 25, cursor), [address]);
  const [tab, setTab] = useState<"holders" | "transfers">("holders");
  const token = state.data?.token;

  if (state.error && !state.data) {
    return (
      <>
        <PageHead eyebrow="Token" title={<Hash value={address} kind="none" full />} />
        <ErrorNote error={state.error} what="this token" />
        <p className="ex-small dim">
          If this is a contract that never emitted a Transfer event, see its <Link href={`/address/${address}`}>address page</Link> instead.
        </p>
      </>
    );
  }
  if (!token) return <PageHead eyebrow="Token" title={<Hash value={address} kind="none" full />} lede="Loading…" />;
  const supply = token.totalSupply ? BigInt(token.totalSupply) : null;
  const decimals = token.standard === "erc20" ? token.decimals : 0;

  return (
    <>
      <PageHead
        eyebrow={`${token.standard.toUpperCase()} token`}
        title={<>{token.name ?? "Unnamed token"}{token.symbol ? <span className="dim"> ({token.symbol})</span> : null}</>}
        aside={
          <span className="ex-row">
            {token.label ? <Tag tone="accent">{token.label}</Tag> : null}
            {token.verified ? <span className="ex-pill ok"><i className="ex-dot" /> Verified source</span> : <Link className="ex-btn ghost" href={`/verify?address=${address}`}>Verify source</Link>}
            <Link className="ex-btn ghost" href={`/address/${address}`}>Contract address page</Link>
          </span>
        }
      />
      <section className="ex-grid-2">
        <Panel title="Token">
          <KV
            rows={[
              ["Contract", <Hash value={address} full />],
              ["Standard", token.standard.toUpperCase()],
              ["Name", token.name ?? <span className="dim">not exposed</span>],
              ["Symbol", token.symbol ?? <span className="dim">not exposed</span>],
              token.standard === "erc20" ? ["Decimals", token.decimals ?? <span className="dim">not exposed</span>] : null,
              token.standard === "erc20" ? ["Total supply", supply !== null ? <strong>{toUnits(supply, token.decimals)} {token.symbol ?? ""}</strong> : <span className="dim">not exposed</span>] : null,
              token.verified ? ["Source", <>{token.verified.name} · <span className="mono">{token.verified.compilerVersion}</span> · {token.verified.match} match</>] : null,
            ]}
          />
        </Panel>
        <Panel title="Activity">
          <KV
            rows={[
              ["Holders", formatInt(token.holderCount)],
              ["Transfers", formatInt(token.transferCount)],
              ["First transfer", <BlockLink number={token.firstBlock} />],
              ["Last transfer", <BlockLink number={token.lastBlock} />],
            ]}
          />
        </Panel>
      </section>
      <section className="ex-stack-14">
        <Tabs tabs={[{ id: "holders", label: `Holders (${formatInt(token.holderCount)})` }, { id: "transfers", label: `Transfers (${formatInt(token.transferCount)})` }]} active={tab} onChange={setTab} />
        {tab === "holders" ? (
          <div className="ex-tablewrap">
            {holders.items.length === 0 ? (
              <Empty>{holders.loading ? "Loading holders…" : "No holder has a non-zero balance."}</Empty>
            ) : (
              <table className="ex-table">
                <thead>
                  <tr>
                    <th className="num">#</th>
                    <th>Holder</th>
                    {token.standard !== "erc20" ? <th>Token id</th> : null}
                    <th className="num">Balance</th>
                    {token.standard === "erc20" && supply ? <th className="num">Share</th> : null}
                    <th className="num">Last change</th>
                  </tr>
                </thead>
                <tbody>
                  {holders.items.map((h, i) => (
                    <tr key={`${h.holder}:${h.tokenId ?? ""}`}>
                      <td className="num" data-label="#">{i + 1}</td>
                      <td data-label="Holder"><Hash value={h.holder} label={h.holderLabel} head={8} tail={6} /></td>
                      {token.standard !== "erc20" ? <td data-label="Token id" className="mono">#{h.tokenId}</td> : null}
                      <td className="num" data-label="Balance">{toUnits(h.balance, decimals)}</td>
                      {token.standard === "erc20" && supply ? <td className="num" data-label="Share">{percent(h.balance, supply)}</td> : null}
                      <td className="num" data-label="Last change"><BlockLink number={h.lastBlock} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <TableFoot shown={holders.items.length} total={holders.total} done={holders.done} loading={holders.loading} onMore={() => void holders.loadMore()} error={holders.error} />
          </div>
        ) : (
          <div className="ex-tablewrap">
            {transfers.loading && transfers.items.length === 0 ? <Empty>Loading transfers…</Empty> : <TransferTable items={transfers.items} showToken={false} />}
            <TableFoot shown={transfers.items.length} done={transfers.done} loading={transfers.loading} onMore={() => void transfers.loadMore()} error={transfers.error} />
          </div>
        )}
      </section>
    </>
  );
}
