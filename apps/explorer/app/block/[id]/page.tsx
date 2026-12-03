"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ApiError, endpoints, type Block, type Tx } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { hexToBigInt, hexToNumber, rpc, type RpcBlock } from "@/lib/rpc";
import { bytes, formatInt, toMrv, toMrvExact } from "@/lib/format";
import { Hash } from "@/components/Hash";
import { Time } from "@/components/Time";
import { TxTable } from "@/components/Tables";
import { ErrorNote, KV, PageHead, Panel, Tag } from "@/components/Ui";
import { BlockscoutLink } from "@/components/Links";

function hexToText(hex: string) {
  const clean = hex.slice(2);
  let out = "";
  for (let i = 0; i + 1 < clean.length; i += 2) {
    const code = parseInt(clean.slice(i, i + 2), 16);
    out += code >= 0x20 && code <= 0x7e ? String.fromCharCode(code) : "·";
  }
  return out;
}

type Loaded = { source: "indexer"; block: Block & { transactions: Tx[]; transactionHashes: string[] } } | { source: "rpc"; block: Block & { transactions: Tx[]; transactionHashes: string[] } };

function fromRpc(raw: RpcBlock): Block & { transactions: Tx[]; transactionHashes: string[] } {
  const gasUsed = hexToNumber(raw.gasUsed);
  const baseFee = hexToBigInt(raw.baseFeePerGas);
  const total = baseFee * BigInt(gasUsed);
  const burned = (total * 7000n) / 10_000n;
  return {
    number: hexToNumber(raw.number),
    numberHex: raw.number,
    hash: raw.hash,
    parentHash: raw.parentHash,
    timestamp: hexToNumber(raw.timestamp),
    miner: raw.miner,
    difficulty: hexToBigInt(raw.difficulty).toString(),
    totalDifficulty: raw.totalDifficulty ? hexToBigInt(raw.totalDifficulty).toString() : null,
    gasLimit: hexToNumber(raw.gasLimit),
    gasUsed,
    baseFeePerGas: raw.baseFeePerGas ? baseFee.toString() : null,
    size: hexToNumber(raw.size),
    nonce: raw.nonce,
    extraData: raw.extraData,
    transactionCount: raw.transactions.length,
    burnedWei: burned.toString(),
    minerFeeWei: (total - burned).toString(),
    transactions: [],
    transactionHashes: raw.transactions,
  };
}

export default function BlockPage() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);
  const state = useAsync<Loaded>(async () => {
    try {
      const { block } = await endpoints.block(id);
      return { source: "indexer", block };
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      const isHash = /^0x[0-9a-fA-F]{64}$/.test(id);
      const raw = await rpc<RpcBlock | null>(isHash ? "eth_getBlockByHash" : "eth_getBlockByNumber", [isHash ? id : `0x${Number(id).toString(16)}`, false]);
      if (!raw) throw new Error("This block does not exist on the chain yet.");
      return { source: "rpc", block: fromRpc(raw) };
    }
  }, [id]);

  if (state.error && !state.data) {
    return (
      <>
        <PageHead eyebrow="Block" title={`Block ${id}`} />
        <ErrorNote error={state.error} what="this block" />
      </>
    );
  }
  if (!state.data) return <PageHead eyebrow="Block" title={`Block ${id}`} lede="Loading…" />;
  const { block, source } = state.data;
  const extra = block.extraData && block.extraData !== "0x" ? (() => { try { return hexToText(block.extraData); } catch { return block.extraData; } })() : "";

  return (
    <>
      <PageHead
        eyebrow="Block"
        title={<span className="ex-row">Block {formatInt(block.number)} {source === "rpc" ? <Tag tone="warn">not indexed yet</Tag> : null}</span>}
        aside={
          <span className="ex-row">
            <Link className="ex-btn ghost" href={`/block/${block.number - 1}`} aria-disabled={block.number === 0}>← Previous</Link>
            <Link className="ex-btn ghost" href={`/block/${block.number + 1}`}>Next →</Link>
            <BlockscoutLink kind="block" id={block.number} />
          </span>
        }
      />
      {source === "rpc" ? <div className="ex-note warn">The indexer has not reached this block; the values below come straight from the RPC and transactions are listed by hash only.</div> : null}
      <section className="ex-grid-2">
        <Panel title="Summary">
          <KV
            rows={[
              ["Hash", <Hash value={block.hash} kind="none" full />],
              ["Parent", <Hash value={block.parentHash} kind="block" full />],
              ["Timestamp", <Time at={block.timestamp} absolute />],
              ["Miner", <Hash value={block.miner} label={block.minerLabel} full />],
              ["Transactions", block.transactionCount],
              ["Size", bytes(block.size)],
              ["Gas used", <>{formatInt(block.gasUsed)}{block.gasLimit ? <span className="dim"> of {formatInt(block.gasLimit)} ({((block.gasUsed / block.gasLimit) * 100).toFixed(2)}%)</span> : null}</>],
              ["Base fee per gas", block.baseFeePerGas ? `${block.baseFeePerGas} wei` : "n/a"],
            ]}
          />
        </Panel>
        <Panel title="Fees and work">
          <KV
            rows={[
              ["Base fee burned (70 %)", <strong>{toMrvExact(block.burnedWei)} MRV</strong>],
              ["Base fee to miner (30 %)", `${toMrvExact(block.minerFeeWei)} MRV`],
              ["Difficulty", block.difficulty ? formatInt(block.difficulty) : "n/a"],
              ["Total difficulty", block.totalDifficulty ? formatInt(block.totalDifficulty) : "n/a"],
              ["Nonce", <span className="mono">{block.nonce ?? "n/a"}</span>],
              ["Extra data", <span className="mono break">{extra || "none"}{extra && block.extraData ? <span className="dim"> ({block.extraData})</span> : null}</span>],
            ]}
          />
        </Panel>
      </section>
      <Panel title={`Transactions (${block.transactionCount})`}>
        {source === "indexer" ? (
          <div className="ex-tablewrap" style={{ border: 0 }}>
            <TxTable items={block.transactions} showBlock={false} emptyText="This block carries no transactions." />
          </div>
        ) : block.transactionHashes.length ? (
          <ul className="ex-stack-8" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {block.transactionHashes.map((hash) => (
              <li key={hash}>
                <Hash value={hash} kind="tx" full />
              </li>
            ))}
          </ul>
        ) : (
          <p className="dim">This block carries no transactions.</p>
        )}
      </Panel>
      {source === "indexer" && block.transactions.length ? (
        <p className="ex-small dim">
          Fees paid in this block: {toMrv(block.transactions.reduce((a, t) => a + BigInt(t.feeWei ?? "0"), 0n), 9)} MRV across {block.transactions.length} transactions.
        </p>
      ) : null}
    </>
  );
}
