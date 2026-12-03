"use client";

import Link from "next/link";
import type { Block, Log, Transfer, Tx } from "@/lib/api";
import { formatInt, toMrv, toUnits, truncate, toMrvAuto } from "@/lib/format";
import { BlockLink, Hash } from "./Hash";
import { Time } from "./Time";
import { Empty, StatusPill, Tag, TypeBadge } from "./Ui";

export function TxTable({ items, emptyText = "No transactions yet.", showBlock = true, context }: { items: Tx[]; emptyText?: string; showBlock?: boolean; context?: string }) {
  if (items.length === 0) return <Empty>{emptyText}</Empty>;
  return (
    <table className="ex-table">
      <thead>
        <tr>
          <th>Transaction</th>
          <th>Type</th>
          <th>Method</th>
          {showBlock ? <th className="num">Block</th> : null}
          <th>Age</th>
          <th>From</th>
          <th>To</th>
          <th className="num">Value</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {items.map((tx) => (
          <tr key={tx.hash}>
            <td data-label="Transaction">
              <Hash value={tx.hash} kind="tx" head={10} tail={6} />
            </td>
            <td data-label="Type">
              <TypeBadge type={tx.type} label={tx.type === 0x4d ? "PQ" : tx.typeLabel} />
            </td>
            <td data-label="Method">
              {tx.contractAddress ? <Tag tone="ok">create</Tag> : tx.method ? <Tag>{tx.method}</Tag> : tx.tags.includes("native-transfer") ? <Tag>transfer</Tag> : tx.selector ? <Tag>{tx.selector}</Tag> : <span className="dim">-</span>}
            </td>
            {showBlock ? (
              <td className="num" data-label="Block">
                <BlockLink number={tx.blockNumber} />
              </td>
            ) : null}
            <td data-label="Age">
              <Time at={tx.timestamp} />
            </td>
            <td data-label="From">
              <Hash value={tx.from} label={tx.fromLabel} current={context === tx.from} head={6} tail={4} copy={false} />
            </td>
            <td data-label="To">
              {tx.contractAddress ? <Hash value={tx.contractAddress} label="created" current={context === tx.contractAddress} head={6} tail={4} copy={false} /> : <Hash value={tx.to} label={tx.toLabel} current={context === tx.to} head={6} tail={4} copy={false} />}
            </td>
            <td className="num" data-label="Value">
              {toMrv(tx.value)} MRV
            </td>
            <td data-label="Status">
              <StatusPill success={tx.success} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function BlockTable({ items }: { items: Block[] }) {
  if (items.length === 0) return <Empty>No blocks indexed yet.</Empty>;
  return (
    <table className="ex-table">
      <thead>
        <tr>
          <th className="num">Block</th>
          <th>Age</th>
          <th className="num">Txs</th>
          <th>Miner</th>
          <th className="num">Gas used</th>
          <th className="num">Base fee</th>
          <th className="num">Burned</th>
          <th>Hash</th>
        </tr>
      </thead>
      <tbody>
        {items.map((block) => (
          <tr key={block.hash}>
            <td className="num" data-label="Block">
              <BlockLink number={block.number} />
            </td>
            <td data-label="Age">
              <Time at={block.timestamp} />
            </td>
            <td className="num" data-label="Txs">
              {block.transactionCount}
            </td>
            <td data-label="Miner">
              <Hash value={block.miner} label={block.minerLabel} head={6} tail={4} copy={false} />
            </td>
            <td className="num" data-label="Gas used">
              {formatInt(block.gasUsed)}
              {block.gasLimit ? <span className="dim"> ({((block.gasUsed / block.gasLimit) * 100).toFixed(1)}%)</span> : null}
            </td>
            <td className="num" data-label="Base fee">
              {block.baseFeePerGas ? `${block.baseFeePerGas} wei` : "-"}
            </td>
            <td className="num" data-label="Burned">
              {toMrvAuto(block.burnedWei)}
            </td>
            <td data-label="Hash">
              <Hash value={block.hash} kind="block" head={10} tail={6} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function transferAmount(t: Transfer) {
  if (t.standard === "erc721") return `#${t.tokenId}`;
  if (t.standard === "erc1155") return `${formatInt(t.value)} × #${t.tokenId}`;
  return `${toUnits(t.value, t.token?.decimals ?? 18)} ${t.token?.symbol ?? ""}`.trim();
}

export function TransferTable({ items, context, showToken = true }: { items: Transfer[]; context?: string; showToken?: boolean }) {
  if (items.length === 0) return <Empty>No token transfers yet.</Empty>;
  return (
    <table className="ex-table">
      <thead>
        <tr>
          <th>Transaction</th>
          <th>Age</th>
          <th>From</th>
          <th>To</th>
          <th className="num">Amount</th>
          {showToken ? <th>Token</th> : null}
        </tr>
      </thead>
      <tbody>
        {items.map((t) => (
          <tr key={t.id}>
            <td data-label="Transaction">
              <Hash value={t.transactionHash} kind="tx" head={10} tail={6} />
            </td>
            <td data-label="Age">
              <Time at={t.timestamp} />
            </td>
            <td data-label="From">
              <Hash value={t.from} label={t.fromLabel} current={context === t.from} head={6} tail={4} copy={false} />
            </td>
            <td data-label="To">
              <Hash value={t.to} label={t.toLabel} current={context === t.to} head={6} tail={4} copy={false} />
            </td>
            <td className="num" data-label="Amount">
              {transferAmount(t)}
            </td>
            {showToken ? (
              <td data-label="Token">
                <Link href={`/token/${t.contract}`}>{t.token?.name ?? t.token?.symbol ?? truncate(t.contract)}</Link> <Tag>{t.standard.toUpperCase()}</Tag>
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function formatArg(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "string") return value;
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  return JSON.stringify(value);
}

export function LogList({ items, showTx = true, raw = false }: { items: Log[]; showTx?: boolean; raw?: boolean }) {
  if (items.length === 0) return <Empty>No events yet.</Empty>;
  return (
    <div className="ex-stack-14">
      {items.map((log) => {
        const args = log.args ?? log.decoded ?? {};
        return (
          <div key={log.id} className="ex-note" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="ex-row-between">
              <span className="ex-row">
                <Tag tone={log.type === "ContractLog" ? undefined : "accent"}>{log.eventName ?? log.type}</Tag>
                <span className="dim ex-small">log {log.logIndex}</span>
                <span className="ex-small">
                  by <Hash value={log.address} label={log.addressLabel} head={6} tail={4} copy={false} />
                </span>
              </span>
              <span className="ex-small dim">
                {showTx ? (
                  <>
                    <Hash value={log.transactionHash} kind="tx" head={8} tail={4} copy={false} /> ·{" "}
                  </>
                ) : null}
                block <BlockLink number={log.blockNumber} /> · <Time at={log.timestamp} />
              </span>
            </div>
            {Object.keys(args).length > 0 ? (
              <dl className="ex-kv" style={{ gridTemplateColumns: "minmax(120px, 180px) minmax(0, 1fr)" }}>
                {Object.entries(args).map(([k, v]) => (
                  <ArgRow key={k} name={k} value={v} />
                ))}
              </dl>
            ) : (
              <span className="ex-small dim">No known ABI for this event; raw topics below.</span>
            )}
            {raw || Object.keys(args).length === 0 ? (
              <pre className="ex-pre">
                {log.topics.map((t, i) => `topic${i}: ${t}`).join("\n")}
                {"\n"}data: {log.data}
              </pre>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function ArgRow({ name, value }: { name: string; value: unknown }) {
  const text = formatArg(value);
  const isAddress = /^0x[0-9a-fA-F]{40}$/.test(text);
  return (
    <>
      <dt className="mono">{name}</dt>
      <dd className="mono break">{isAddress ? <Hash value={text.toLowerCase()} full copy /> : text}</dd>
    </>
  );
}
