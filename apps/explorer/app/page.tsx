"use client";

import Link from "next/link";
import { endpoints } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { compactNumber, formatInt, seconds, toMrv, truncate, toMrvAuto } from "@/lib/format";
import { SearchBox } from "@/components/SearchBox";
import { Chart } from "@/components/Charts";
import { BlockLink, Hash } from "@/components/Hash";
import { Time } from "@/components/Time";
import { ErrorNote, Panel, Tag, Tile } from "@/components/Ui";
import { TokenStrip } from "@/components/Links";

export default function Home() {
  const stats = useAsync(() => endpoints.stats(), [], 8000);
  const blocks = useAsync(() => endpoints.blocks(10), [], 8000);
  const txs = useAsync(() => endpoints.txs(10), [], 8000);
  const daily = useAsync(() => endpoints.daily(30), [], 120_000);
  const t = stats.data?.totals;
  const r = stats.data?.recent;

  return (
    <>
      <section className="ex-stack-14" style={{ maxWidth: 860 }}>
        <span className="ex-eyebrow">Minerva testnet · chain 77138</span>
        <h1 className="ex-h1">Every block, every post-quantum signature, with its hash.</h1>
        <SearchBox />
      </section>

      <ErrorNote error={stats.error && !stats.data ? stats.error : null} what="network statistics" />
      <section className="ex-tiles" aria-label="Network statistics">
        <Tile label="Head block" value={stats.data?.head ? formatInt(stats.data.head.number) : "…"} sub={stats.data?.head ? <Time at={stats.data.head.timestamp} /> : "waiting for the indexer"} />
        <Tile label="Average block time" value={r ? seconds(r.avgBlockTimeSeconds) : "…"} sub={stats.data ? `target ${stats.data.network.targetBlockTimeSeconds ?? 12} s · last ${r?.sampleBlocks ?? 0} blocks` : undefined} />
        <Tile label="Transactions" value={t ? formatInt(t.transactions) : "…"} sub={t ? `${formatInt(t.pqTransactions)} post-quantum (MinervaPQTxV1)` : undefined} />
        <Tile label="PQ accounts" value={t ? formatInt(t.pqAccounts) : "…"} sub="ML-DSA-65 signers seen on chain" />
        <Tile label="Burned base fees" value={t ? toMrvAuto(t.burnedWei) : "…"} sub={t ? `${t.baseFeeBurnBps / 100}% of every base fee; ${toMrvAuto(t.minerBaseFeeWei)} to miners` : undefined} />
        <Tile label="Contracts" value={t ? formatInt(t.contracts) : "…"} sub={t ? `${formatInt(t.verifiedContracts)} verified` : undefined} />
        <Tile label="Tokens" value={t ? formatInt(t.tokens) : "…"} sub={t ? `${formatInt(t.tokenTransfers)} transfers` : undefined} />
        <Tile label="Addresses" value={t ? formatInt(t.addresses) : "…"} sub={r ? `${formatInt(r.transactionsLast24h)} txs in the last 24 h` : undefined} />
      </section>

      <section aria-label="MRV token contract" className="ex-panel ex-token-panel">
        <div className="ex-row-between" style={{ flexWrap: "wrap", gap: 10 }}>
          <div className="ex-stack-4">
            <span className="ex-eyebrow">Token</span>
            <h2 className="ex-h2">MRV contract on Robinhood Chain</h2>
          </div>
          <span className="ex-small dim">Native MRV on this testnet bridges 1:1 to the ERC-20 below.</span>
        </div>
        <TokenStrip full />
      </section>

      <section className="ex-grid-2">
        <Panel title="Latest blocks" aside={<Link href="/blocks">All blocks</Link>}>
          <ErrorNote error={blocks.error && !blocks.data ? blocks.error : null} what="blocks" />
          <div className="ex-feed">
            {(blocks.data?.items ?? []).map((block) => (
              <div key={block.hash} className="ex-feed-row">
                <span className="ex-feed-icon">BLK</span>
                <div className="ex-feed-main">
                  <span>
                    <BlockLink number={block.number} /> <span className="dim ex-small">· <Time at={block.timestamp} /></span>
                  </span>
                  <span className="ex-small dim">
                    miner <Hash value={block.miner} label={block.minerLabel} head={6} tail={4} copy={false} />
                  </span>
                </div>
                <div className="ex-feed-right">
                  <span>{block.transactionCount} {block.transactionCount === 1 ? "tx" : "txs"}</span>
                  <span className="ex-small dim">{formatInt(block.gasUsed)} gas</span>
                </div>
              </div>
            ))}
            {blocks.data && blocks.data.items.length === 0 ? <p className="ex-empty">No blocks indexed yet.</p> : null}
          </div>
        </Panel>
        <Panel title="Latest transactions" aside={<Link href="/txs">All transactions</Link>}>
          <ErrorNote error={txs.error && !txs.data ? txs.error : null} what="transactions" />
          <div className="ex-feed">
            {(txs.data?.items ?? []).map((tx) => (
              <div key={tx.hash} className="ex-feed-row">
                <span className="ex-feed-icon" style={tx.type === 0x4d ? { color: "var(--accent)" } : undefined}>{tx.type === 0x4d ? "PQ" : "TX"}</span>
                <div className="ex-feed-main">
                  <span className="ex-row" style={{ gap: 8 }}>
                    <Hash value={tx.hash} kind="tx" head={10} tail={6} copy={false} />
                    {tx.method ? <Tag>{tx.method}</Tag> : tx.contractAddress ? <Tag tone="ok">create</Tag> : null}
                    {tx.success === false ? <Tag tone="bad">failed</Tag> : null}
                  </span>
                  <span className="ex-small dim">
                    <Hash value={tx.from} label={tx.fromLabel} head={6} tail={4} copy={false} /> → {tx.contractAddress ? <Hash value={tx.contractAddress} label="created" head={6} tail={4} copy={false} /> : <Hash value={tx.to} label={tx.toLabel} head={6} tail={4} copy={false} />}
                  </span>
                </div>
                <div className="ex-feed-right">
                  <span>{toMrv(tx.value)} MRV</span>
                  <span className="ex-small dim">
                    <Time at={tx.timestamp} />
                  </span>
                </div>
              </div>
            ))}
            {txs.data && txs.data.items.length === 0 ? <p className="ex-empty">No transactions indexed yet.</p> : null}
          </div>
        </Panel>
      </section>

      <section className="ex-stack-14">
        <div className="ex-row-between">
          <h2 className="ex-h2">Last 30 days</h2>
          <Link href="/charts">All charts</Link>
        </div>
        <ErrorNote error={daily.error && !daily.data ? daily.error : null} what="daily statistics" />
        <div className="ex-grid-3">
          <Panel>
            <Chart title="Blocks per day" labels={(daily.data?.days ?? []).map((d) => d.day)} series={[{ name: "Blocks", color: "var(--series-1)", values: (daily.data?.days ?? []).map((d) => d.blocks) }]} height={160} headline={daily.data ? compactNumber(daily.data.days.reduce((a, d) => a + d.blocks, 0)) : undefined} />
          </Panel>
          <Panel>
            <Chart title="Transactions per day" labels={(daily.data?.days ?? []).map((d) => d.day)} series={[{ name: "Transactions", color: "var(--series-1)", values: (daily.data?.days ?? []).map((d) => d.transactions) }]} height={160} headline={daily.data ? compactNumber(daily.data.days.reduce((a, d) => a + d.transactions, 0)) : undefined} />
          </Panel>
          <Panel>
            <Chart title="Burned base fees per day (gwei)" labels={(daily.data?.days ?? []).map((d) => d.day)} series={[{ name: "Burned (gwei)", color: "var(--series-1)", values: (daily.data?.days ?? []).map((d) => Number(d.burnedWei) / 1e9) }]} format={(v) => (v === 0 ? "0" : v < 0.01 ? v.toFixed(4) : v.toFixed(2))} height={160} headline={daily.data ? toMrvAuto(daily.data.days.reduce((a, d) => a + BigInt(d.burnedWei), 0n)) : undefined} />
          </Panel>
        </div>
      </section>

      <p className="ex-small dim" style={{ maxWidth: 800 }}>
        Minerva transactions of type 0x4d (MinervaPQTxV1) carry an ML-DSA-65 public key and signature instead of a secp256k1 signature. The explorer shows both the key commitment and the raw
        material for every one of them. Addresses shown with a tag are labelled system or bridge contracts; see {" "}
        <Link href="/proofs">Proofs</Link> for downloadable evidence bundles, or the bridge vault at <Hash value="0xda32fdd8f5c7b867f21fb5743eb06e779afc4abf" head={6} tail={4} copy={false} /> ({truncate("MinervaNativeBridgeVault", 24, 0)}).
      </p>
    </>
  );
}
