"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { keccak256, type Hex } from "viem";
import { ApiError, endpoints, type TxDetail } from "@/lib/api";
import { BRIDGE_URL, BRIDGE_VAULT } from "@/lib/config";
import { useAsync } from "@/lib/hooks";
import { hexToBigInt, hexToNumber, rpc, type RpcReceipt, type RpcTx } from "@/lib/rpc";
import { bytes, formatInt, toGwei, toMrv, toMrvExact } from "@/lib/format";
import { CopyButton, Hash } from "@/components/Hash";
import { Time } from "@/components/Time";
import { LogList, TransferTable, formatArg } from "@/components/Tables";
import { ErrorNote, KV, PageHead, Panel, StatusPill, Tag, Tags, Toggle, TypeBadge } from "@/components/Ui";
import { BlockscoutLink } from "@/components/Links";

interface Loaded {
  source: "indexer" | "rpc";
  pending: boolean;
  tx: TxDetail;
}

function fromRpc(raw: RpcTx, receipt: RpcReceipt | null): TxDetail {
  const type = hexToNumber(raw.type ?? "0x0");
  const gasUsed = receipt ? hexToNumber(receipt.gasUsed) : null;
  const price = receipt?.effectiveGasPrice ?? raw.gasPrice ?? raw.maxFeePerGas ?? "0x0";
  const pq =
    type === 0x4d
      ? {
          account: raw.account?.toLowerCase() ?? raw.from.toLowerCase(),
          factorySalt: raw.factorySalt ?? null,
          algorithm: raw.pqAlgorithm ? hexToNumber(raw.pqAlgorithm) : null,
          algorithmLabel: raw.pqAlgorithm && hexToNumber(raw.pqAlgorithm) === 1 ? "ML-DSA-65" : undefined,
          policyVersion: raw.policyVersion ? hexToNumber(raw.policyVersion) : null,
          publicKeyCommitment: raw.pqPublicKey && raw.pqPublicKey !== "0x" ? keccak256(raw.pqPublicKey as Hex) : null,
          publicKeyBytes: raw.pqPublicKey ? (raw.pqPublicKey.length - 2) / 2 : 0,
          signatureBytes: raw.pqSignature ? (raw.pqSignature.length - 2) / 2 : 0,
          publicKey: raw.pqPublicKey ?? null,
          signature: raw.pqSignature ?? null,
        }
      : undefined;
  return {
    hash: raw.hash,
    blockNumber: raw.blockNumber ? hexToNumber(raw.blockNumber) : -1,
    blockHash: raw.blockHash,
    transactionIndex: raw.transactionIndex ? hexToNumber(raw.transactionIndex) : 0,
    timestamp: 0,
    from: raw.from.toLowerCase(),
    to: raw.to?.toLowerCase() ?? null,
    value: hexToBigInt(raw.value).toString(),
    nonce: hexToNumber(raw.nonce),
    type,
    typeLabel: type === 0x4d ? "MinervaPQTxV1" : type === 2 ? "EIP-1559" : type === 1 ? "EIP-2930" : "Legacy",
    status: receipt ? receipt.status : undefined,
    success: receipt ? receipt.status !== "0x0" : undefined,
    gasUsed,
    gasPrice: raw.gasPrice ? hexToBigInt(raw.gasPrice).toString() : null,
    effectiveGasPrice: hexToBigInt(price).toString(),
    feeWei: gasUsed !== null ? (hexToBigInt(price) * BigInt(gasUsed)).toString() : null,
    contractAddress: receipt?.contractAddress?.toLowerCase() ?? null,
    method: null,
    selector: raw.input.length >= 10 ? raw.input.slice(0, 10) : null,
    tags: type === 0x4d ? ["pq-tx"] : [],
    logCount: receipt?.logs.length ?? 0,
    pq,
    input: raw.input,
    gas: hexToNumber(raw.gas),
    maxFeePerGas: raw.maxFeePerGas ? hexToBigInt(raw.maxFeePerGas).toString() : null,
    maxPriorityFeePerGas: raw.maxPriorityFeePerGas ? hexToBigInt(raw.maxPriorityFeePerGas).toString() : null,
    logs: (receipt?.logs ?? []).map((log, i) => ({
      id: `${raw.hash}:${i}`,
      type: "ContractLog",
      eventName: null,
      address: log.address.toLowerCase(),
      blockNumber: hexToNumber(receipt!.blockNumber),
      transactionHash: raw.hash,
      transactionIndex: 0,
      logIndex: hexToNumber(log.logIndex),
      timestamp: 0,
      topics: log.topics,
      data: log.data,
      tags: [],
    })),
    tokenTransfers: [],
    confirmations: 0,
  };
}

function HexBlob({ label, value }: { label: string; value: string | null | undefined }) {
  const [open, setOpen] = useState(false);
  if (!value) return null;
  return (
    <div className="ex-stack-8">
      <div className="ex-row-between">
        <span className="ex-label">
          {label} · {bytes((value.length - 2) / 2)}
        </span>
        <span className="ex-row" style={{ gap: 6 }}>
          <CopyButton value={value} label={`Copy ${label}`} />
          <Toggle open={open} onToggle={() => setOpen((v) => !v)} labels={["Show hex", "Hide hex"]} />
        </span>
      </div>
      {open ? <pre className="ex-pre">{value}</pre> : null}
    </div>
  );
}

export default function TxPage() {
  const params = useParams<{ hash: string }>();
  const hash = decodeURIComponent(params.hash).toLowerCase();
  const [rawLogs, setRawLogs] = useState(false);
  const state = useAsync<Loaded>(
    async () => {
      try {
        const { transaction } = await endpoints.tx(hash);
        return { source: "indexer", pending: false, tx: transaction };
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 404) throw error;
        const [raw, receipt] = await Promise.all([rpc<RpcTx | null>("eth_getTransactionByHash", [hash]), rpc<RpcReceipt | null>("eth_getTransactionReceipt", [hash])]);
        if (!raw) throw new Error("No transaction with this hash is known to the node or the indexer.");
        return { source: "rpc", pending: !raw.blockNumber, tx: fromRpc(raw, receipt) };
      }
    },
    [hash],
    15_000,
  );

  if (state.error && !state.data) {
    return (
      <>
        <PageHead eyebrow="Transaction" title={<Hash value={hash} kind="none" full />} />
        <ErrorNote error={state.error} what="this transaction" />
      </>
    );
  }
  if (!state.data) return <PageHead eyebrow="Transaction" title={<Hash value={hash} kind="none" full />} lede="Loading…" />;
  const { tx, source, pending } = state.data;
  const effective = BigInt(tx.effectiveGasPrice ?? "0");
  const fee = tx.feeWei ? BigInt(tx.feeWei) : null;
  const messageHash = tx.logs.flatMap((l) => Object.entries(l.args ?? {}).filter(([k]) => /messageHash/i.test(k)).map(([, v]) => formatArg(v)))[0];
  const bridgeRelated = tx.to === BRIDGE_VAULT || tx.logs.some((l) => l.addressLabel?.startsWith("Bridge ·"));

  return (
    <>
      <PageHead
        eyebrow="Transaction"
        title={<Hash value={tx.hash} kind="none" full />}
        aside={
          <span className="ex-row">
            <StatusPill success={tx.success} pending={pending} />
            <TypeBadge type={tx.type} label={tx.typeLabel} />
            {source === "rpc" && !pending ? <Tag tone="warn">not indexed yet</Tag> : null}
            {!pending ? <BlockscoutLink kind="tx" id={tx.hash} /> : null}
          </span>
        }
      />
      {pending ? <div className="ex-note warn">This transaction is in the node's pool and has not been mined yet. The page refreshes every 15 seconds.</div> : null}
      {bridgeRelated ? (
        <div className="ex-note">
          This transaction touches the Minerva native bridge.{" "}
          <a href={`${BRIDGE_URL}/transfers/${messageHash ? `#${messageHash}` : ""}`}>Track on the bridge →</a>
        </div>
      ) : null}

      <section className="ex-grid-2">
        <Panel title="Overview">
          <KV
            rows={[
              ["Status", <StatusPill success={tx.success} pending={pending} />],
              ["Block", tx.blockNumber >= 0 ? <><Link href={`/block/${tx.blockNumber}`} className="mono">{formatInt(tx.blockNumber)}</Link>{source === "indexer" ? <span className="dim"> · {formatInt(tx.confirmations)} confirmations</span> : null}</> : <span className="dim">pending</span>],
              ["Position", tx.blockNumber >= 0 ? `index ${tx.transactionIndex}` : "n/a"],
              tx.timestamp ? ["Timestamp", <Time at={tx.timestamp} absolute />] : null,
              ["From", <Hash value={tx.from} label={tx.fromLabel} full />],
              tx.contractAddress ? ["Created contract", <Hash value={tx.contractAddress} label="created" full />] : ["To", <Hash value={tx.to} label={tx.toLabel} full />],
              ["Value", <strong>{toMrvExact(tx.value)} MRV</strong>],
              ["Nonce", tx.nonce ?? "n/a"],
              ["Method", tx.decoded ? <span className="mono">{tx.decoded.signature}</span> : tx.selector ? <span className="mono">{tx.selector} <span className="dim">(unknown selector)</span></span> : <span className="dim">none (plain transfer)</span>],
              tx.tags.length ? ["Tags", <Tags tags={tx.tags} max={10} />] : null,
            ]}
          />
        </Panel>
        <Panel title="Fee">
          <KV
            rows={[
              ["Transaction fee", fee !== null ? <strong>{toMrvExact(fee)} MRV</strong> : <span className="dim">unknown until mined</span>],
              ["Gas used", tx.gasUsed !== null ? <>{formatInt(tx.gasUsed)}{tx.gas ? <span className="dim"> of {formatInt(tx.gas)} limit ({((tx.gasUsed / tx.gas) * 100).toFixed(1)}%)</span> : null}</> : "n/a"],
              ["Effective gas price", `${toGwei(effective)} gwei (${effective.toString()} wei)`],
              tx.maxFeePerGas ? ["Max fee per gas", `${toGwei(tx.maxFeePerGas)} gwei`] : null,
              tx.maxPriorityFeePerGas ? ["Max priority fee", `${toGwei(tx.maxPriorityFeePerGas)} gwei`] : null,
              ["Base fee burned", <span className="dim">70 % of the block base fee for this gas leaves the supply; the block page shows the amount.</span>],
            ]}
          />
        </Panel>
      </section>

      {tx.pq ? (
        <Panel title="Post-quantum authorization" aside={<Tag tone="accent">{tx.pq.algorithmLabel ?? "PQ"}</Tag>}>
          <p className="ex-small dim" style={{ maxWidth: 820 }}>
            A MinervaPQTxV1 transaction has no secp256k1 signature (v, r and s are null). The sender proves control of the account with an {tx.pq.algorithmLabel ?? "post-quantum"} signature that the node verifies through the
            precompile at 0x…4D00 before the transaction executes.
          </p>
          <KV
            rows={[
              ["Algorithm", `${tx.pq.algorithmLabel ?? "unknown"} (id ${tx.pq.algorithm ?? "?"})`],
              ["Account", <Hash value={tx.pq.account} full />],
              ["Factory salt", <span className="mono break">{tx.pq.factorySalt ?? "n/a"}</span>],
              ["Policy version", tx.pq.policyVersion ?? "n/a"],
              ["Public key commitment", <span className="mono break">{tx.pq.publicKeyCommitment ?? "n/a"} <span className="dim">(keccak256 of the public key)</span></span>],
              ["Public key", bytes(tx.pq.publicKeyBytes)],
              ["Signature", bytes(tx.pq.signatureBytes)],
            ]}
          />
          <HexBlob label="Public key" value={tx.pq.publicKey} />
          <HexBlob label="Signature" value={tx.pq.signature} />
        </Panel>
      ) : null}

      {tx.decoded ? (
        <Panel title="Decoded call">
          <KV rows={[["Function", <span className="mono">{tx.decoded.signature}</span>], ...Object.entries(tx.decoded.args).map(([k, v]): [string, ReactNode] => [k, <span className="mono break">{/^0x[0-9a-fA-F]{40}$/.test(formatArg(v)) ? <Hash value={formatArg(v).toLowerCase()} full /> : formatArg(v)}</span>])]} />
        </Panel>
      ) : null}

      {tx.tokenTransfers.length ? (
        <Panel title={`Token transfers (${tx.tokenTransfers.length})`}>
          <div className="ex-tablewrap" style={{ border: 0 }}>
            <TransferTable items={tx.tokenTransfers} />
          </div>
        </Panel>
      ) : null}

      <Panel title={`Events (${tx.logs.length})`} aside={tx.logs.length ? <Toggle open={rawLogs} onToggle={() => setRawLogs((v) => !v)} labels={["Show raw topics", "Hide raw topics"]} /> : undefined}>
        <LogList items={tx.logs} showTx={false} raw={rawLogs} />
      </Panel>

      <Panel title="Input data">
        <HexBlob label="Calldata" value={tx.input} />
        {tx.input === "0x" ? <p className="dim ex-small">Empty calldata.</p> : null}
      </Panel>
    </>
  );
}
