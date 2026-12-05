"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { decodeFunctionResult, encodeFunctionData, type Abi, type AbiFunction } from "viem";
import { endpoints, type AddressActivity, type ContractDetail, type PqAccountDetail, type Verified } from "@/lib/api";
import { useAsync, usePaged } from "@/lib/hooks";
import { rpc } from "@/lib/rpc";
import { bytes, formatInt, toMrvExact, toUnits } from "@/lib/format";
import { BlockLink, Hash } from "@/components/Hash";
import { Time } from "@/components/Time";
import { LogList, TransferTable, TxTable, formatArg } from "@/components/Tables";
import { Empty, ErrorNote, KV, PageHead, Panel, TableFoot, Tabs, Tag, Tags } from "@/components/Ui";
import { BlockscoutLink } from "@/components/Links";

type Tab = "txs" | "transfers" | "events" | "tokens";

function AddressTxs({ address }: { address: string }) {
  const page = usePaged((cursor) => endpoints.addressTxs(address, 25, cursor), [address]);
  return (
    <div className="ex-tablewrap">
      {page.loading && page.items.length === 0 ? <div className="ex-empty">Loading…</div> : <TxTable items={page.items} context={address} emptyText="No transactions involve this address yet." />}
      <TableFoot shown={page.items.length} total={page.total} done={page.done} loading={page.loading} onMore={() => void page.loadMore()} error={page.error} />
    </div>
  );
}

function AddressTransfers({ address }: { address: string }) {
  const page = usePaged((cursor) => endpoints.addressTransfers(address, 25, cursor), [address]);
  return (
    <div className="ex-tablewrap">
      {page.loading && page.items.length === 0 ? <div className="ex-empty">Loading…</div> : <TransferTable items={page.items} context={address} />}
      <TableFoot shown={page.items.length} done={page.done} loading={page.loading} onMore={() => void page.loadMore()} error={page.error} />
    </div>
  );
}

function AddressEvents({ address }: { address: string }) {
  const page = usePaged((cursor) => endpoints.addressLogs(address, 25, cursor), [address]);
  return (
    <div className="ex-stack-14">
      {page.loading && page.items.length === 0 ? <Empty>Loading…</Empty> : <LogList items={page.items} />}
      <TableFoot shown={page.items.length} done={page.done} loading={page.loading} onMore={() => void page.loadMore()} error={page.error} />
    </div>
  );
}

function AddressTokens({ data }: { data: AddressActivity }) {
  if (data.tokenBalances.length === 0) return <Empty>This address holds no indexed tokens.</Empty>;
  return (
    <div className="ex-tablewrap">
      <table className="ex-table">
        <thead>
          <tr>
            <th>Token</th>
            <th>Standard</th>
            <th className="num">Balance</th>
            <th className="num">Last change</th>
          </tr>
        </thead>
        <tbody>
          {data.tokenBalances.map((b) => (
            <tr key={`${b.contract}:${b.tokenId ?? ""}`}>
              <td data-label="Token">
                <Link href={`/token/${b.contract}`}>{b.token.name ?? b.token.symbol ?? b.contract}</Link>
                {b.token.symbol ? <span className="dim"> ({b.token.symbol})</span> : null}
              </td>
              <td data-label="Standard"><Tag>{b.token.standard.toUpperCase()}</Tag></td>
              <td className="num" data-label="Balance">
                {b.token.standard === "erc20" ? toUnits(b.balance, b.token.decimals) : b.token.standard === "erc721" ? `#${b.tokenId}` : `${formatInt(b.balance)} × #${b.tokenId}`}
              </td>
              <td className="num" data-label="Last change"><BlockLink number={b.lastBlock} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PqPanel({ address }: { address: string }) {
  const state = useAsync(() => endpoints.account(address), [address]);
  const account: PqAccountDetail | undefined = state.data?.account;
  if (!account) return null;
  return (
    <Panel title="PQ account" aside={<Tag tone="accent">{account.algorithmLabel ?? "post-quantum"}</Tag>}>
      <p className="ex-small dim">This address has authorized transactions with a post-quantum key. The commitment is keccak256 of the current ML-DSA-65 public key; a rotation replaces it.</p>
      <KV
        rows={[
          ["Public key commitment", <span className="mono break">{account.pqPublicKeyCommitment ?? "unknown"}</span>],
          ["Policy version", account.policyVersion ?? "n/a"],
          ["PQ transactions", formatInt(account.pqTransactionCount)],
          ["executePQ calls", formatInt(account.executePQCount)],
          ["Key rotations", formatInt(account.rotationCount)],
          account.createdTx ? ["Account created", <><Hash value={account.createdTx} kind="tx" head={10} tail={6} /> <span className="dim">at block</span> <BlockLink number={account.createdBlock} /></>] : null,
          ["First seen", <BlockLink number={account.firstBlock} />],
          ["Last activity", <BlockLink number={account.lastBlock} />],
          ["Proof bundle", <Link href={`/proofs/pq-accounts/${address}`}>Open the PQ account proof</Link>],
        ]}
      />
      {account.rotations.length ? (
        <div className="ex-stack-8">
          <span className="ex-h3">Rotation history</span>
          <ul className="ex-timeline">
            {account.rotations.map((r) => (
              <li key={r.id}>
                <div className="ex-stack-8" style={{ gap: 2 }}>
                  <span>
                    <span className="mono break">{r.decoded?.previousPublicKeyCommitment}</span> → <span className="mono break">{r.decoded?.newPublicKeyCommitment}</span>
                  </span>
                  <span className="ex-small dim">
                    <Hash value={r.transactionHash} kind="tx" head={10} tail={6} copy={false} /> · block <BlockLink number={r.blockNumber} /> · <Time at={r.timestamp} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Panel>
  );
}

function ReadFunctions({ address, abi }: { address: string; abi: Abi }) {
  const fns = abi.filter((f): f is AbiFunction => f.type === "function" && (f.stateMutability === "view" || f.stateMutability === "pure") && f.inputs.length === 0);
  const [results, setResults] = useState<Record<string, string>>({});
  if (fns.length === 0) return <Empty>No parameterless view functions in the ABI.</Empty>;
  async function call(fn: AbiFunction) {
    try {
      const data = encodeFunctionData({ abi: [fn], functionName: fn.name });
      const raw = await rpc<string>("eth_call", [{ to: address, data }, "latest"]);
      const decoded: unknown = decodeFunctionResult({ abi: [fn], functionName: fn.name, data: raw as `0x${string}` });
      setResults((r) => ({ ...r, [fn.name]: formatArg(decoded) }));
    } catch (error) {
      setResults((r) => ({ ...r, [fn.name]: `error: ${error instanceof Error ? error.message : String(error)}` }));
    }
  }
  return (
    <div className="ex-stack-8">
      {fns.map((fn) => (
        <div key={fn.name} className="ex-note" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="ex-row-between">
            <span className="mono">
              {fn.name}() <span className="dim">→ {fn.outputs.map((o) => o.type).join(", ")}</span>
            </span>
            <button type="button" className="ex-btn ghost" onClick={() => void call(fn)}>
              Query
            </button>
          </div>
          {results[fn.name] !== undefined ? <pre className="ex-pre">{results[fn.name]}</pre> : null}
        </div>
      ))}
    </div>
  );
}

function ContractPanel({ address, data }: { address: string; data: AddressActivity }) {
  const detail = useAsync(() => endpoints.contract(address), [address]);
  const contract: ContractDetail | undefined = detail.data?.contract;
  const verified: Verified | null = contract?.verified ?? data.verified;
  const [tab, setTab] = useState<"source" | "abi" | "read">("source");
  const [file, setFile] = useState<string | null>(null);
  const sources = verified?.sources ?? {};
  const files = Object.keys(sources);
  const current = file ?? verified?.sourcePath ?? files[0] ?? null;
  return (
    <Panel
      title="Contract"
      aside={
        verified ? (
          <span className="ex-pill ok">
            <i className="ex-dot" /> Verified · {verified.match} match
          </span>
        ) : (
          <Link className="ex-btn" href={`/verify?address=${address}`}>
            Verify this contract
          </Link>
        )
      }
    >
      <KV
        rows={[
          data.creator ? ["Creator", <Hash value={data.creator} full />] : null,
          data.creationTx ? ["Creation transaction", <Hash value={data.creationTx} kind="tx" full />] : null,
          data.creationBlock !== null ? ["Created at block", <BlockLink number={data.creationBlock} />] : ["Deployed", <span className="dim">at genesis or before the index starts</span>],
          ["Code size", bytes(data.live.codeSize)],
          verified ? ["Name", <strong>{verified.name}</strong>] : null,
          verified ? ["Compiler", <span className="mono">{verified.compilerVersion}</span>] : null,
          verified ? ["Settings", `${verified.evmVersion ?? "default EVM"} · optimizer ${verified.optimizer ? `on (${verified.optimizerRuns ?? "?"} runs)` : "off"}`] : null,
          verified?.constructorArgs ? ["Constructor args", <span className="mono break">{verified.constructorArgs}</span>] : null,
          verified ? ["Verified", <Time at={Math.floor(new Date(verified.verifiedAt).getTime() / 1000)} absolute />] : null,
        ]}
      />
      {verified ? (
        <>
          <Tabs tabs={[{ id: "source", label: `Source (${files.length})` }, { id: "abi", label: "ABI" }, { id: "read", label: "Read" }]} active={tab} onChange={setTab} />
          {tab === "source" ? (
            <div className="ex-stack-8">
              {files.length > 1 ? (
                <div className="ex-chips">
                  {files.map((f) => (
                    <button key={f} type="button" className="ex-chip" data-active={f === current || undefined} onClick={() => setFile(f)}>
                      {f}
                    </button>
                  ))}
                </div>
              ) : null}
              {current ? <pre className="ex-pre code">{sources[current]?.content}</pre> : <Empty>Sources are loading.</Empty>}
            </div>
          ) : null}
          {tab === "abi" ? <pre className="ex-pre">{JSON.stringify(verified.abi, null, 2)}</pre> : null}
          {tab === "read" ? <ReadFunctions address={address} abi={verified.abi as Abi} /> : null}
        </>
      ) : (
        <p className="ex-small dim">No verified source yet. Anyone can submit the Solidity standard JSON input; the indexer recompiles it and compares the bytecode.</p>
      )}
    </Panel>
  );
}

export default function AddressPage() {
  const params = useParams<{ address: string }>();
  const address = decodeURIComponent(params.address).toLowerCase();
  const valid = /^0x[0-9a-f]{40}$/.test(address);
  const state = useAsync(() => endpoints.address(address), [address], 20_000);
  const [tab, setTab] = useState<Tab>("txs");

  if (!valid) {
    return (
      <>
        <PageHead eyebrow="Address" title={address} />
        <div className="ex-note bad">This is not a valid 20-byte address.</div>
      </>
    );
  }
  if (state.error && !state.data) {
    return (
      <>
        <PageHead eyebrow="Address" title={<Hash value={address} kind="none" full />} />
        <ErrorNote error={state.error} what="this address" />
      </>
    );
  }
  if (!state.data) return <PageHead eyebrow="Address" title={<Hash value={address} kind="none" full />} lede="Loading…" />;
  const data = state.data;
  const isContract = data.isContract || data.live.hasCode === true;
  const isPq = Boolean(data.pqAccount) || Boolean(data.live.accountControl?.exists);
  // Minerva reserves 0x…4D00 to 0x…4DFF for precompiles: native code in the node, no bytecode at the address.
  const isPrecompile = /^0x0{34}4d[0-9a-f]{2}$/i.test(address);

  return (
    <>
      <PageHead
        eyebrow={isPrecompile ? "Precompile" : isContract ? (data.token ? "Token contract" : "Contract") : isPq ? "PQ account" : "Address"}
        title={<Hash value={address} kind="none" full />}
        aside={
          <span className="ex-row">
            {data.label ? <Tag tone="accent">{data.label}</Tag> : null}
            {isContract ? <Tag tone="ok">contract</Tag> : null}
            {isPq ? <Tag tone="accent">post-quantum</Tag> : null}
            {data.token ? <Link className="ex-btn ghost" href={`/token/${address}`}>Token page</Link> : null}
            <BlockscoutLink kind={data.token ? "token" : "address"} id={address} />
          </span>
        }
      />
      <section className="ex-grid-2">
        <Panel title="Live state" aside={<span className="ex-small dim">read from the node</span>}>
          <KV
            rows={[
              ["Balance", <strong>{data.live.balanceWei !== null ? `${toMrvExact(data.live.balanceWei)} MRV` : "unavailable"}</strong>],
              ["Nonce", data.live.nonce ?? "unavailable"],
              [
                "Code",
                isPrecompile
                  ? "precompile: implemented in the node, no bytecode by design (like ecrecover at 0x…01 on Ethereum)"
                  : data.live.hasCode === null
                    ? "unavailable"
                    : data.live.hasCode
                      ? bytes(data.live.codeSize)
                      : "none (account)",
              ],
              data.live.accountControl
                ? ["Account control", <span>{data.live.accountControl.exists ? <>registered · {data.live.accountControl.deployed ? "deployed" : "not deployed"} · algorithm {data.live.accountControl.algorithm === 1 ? "ML-DSA-65" : data.live.accountControl.algorithm} · policy v{data.live.accountControl.policyVersion}</> : <span className="dim">no PQ control record{data.live.accountControl.controlRuleActive ? " (rule active)" : ""}</span>}</span>]
                : null,
              data.live.accountControl?.exists ? ["Control commitment", <span className="mono break">{data.live.accountControl.commitment}</span>] : null,
            ]}
          />
        </Panel>
        <Panel title="Indexed activity">
          <KV
            rows={[
              ["Transactions", formatInt(data.txCount)],
              ["Events", formatInt(data.logCount)],
              ["Token transfers", formatInt(data.transferCount)],
              data.minedBlocks ? ["Blocks mined", formatInt(data.minedBlocks)] : null,
              ["First seen", data.firstSeenBlock !== null ? <BlockLink number={data.firstSeenBlock} /> : <span className="dim">not seen yet</span>],
              ["Last seen", data.lastSeenBlock !== null ? <BlockLink number={data.lastSeenBlock} /> : <span className="dim">-</span>],
              data.tags.length ? ["Tags", <Tags tags={data.tags} max={12} />] : null,
            ]}
          />
        </Panel>
      </section>
      {isPq ? <PqPanel address={address} /> : null}
      {isContract ? <ContractPanel address={address} data={data} /> : null}
      <section className="ex-stack-14">
        <Tabs
          tabs={[
            { id: "txs", label: `Transactions (${formatInt(data.txCount)})` },
            { id: "transfers", label: `Token transfers (${formatInt(data.transferCount)})` },
            { id: "events", label: `Events (${formatInt(data.logCount)})` },
            { id: "tokens", label: `Tokens (${data.tokenBalances.length})` },
          ]}
          active={tab}
          onChange={setTab}
        />
        {tab === "txs" ? <AddressTxs address={address} /> : null}
        {tab === "transfers" ? <AddressTransfers address={address} /> : null}
        {tab === "events" ? <AddressEvents address={address} /> : null}
        {tab === "tokens" ? <AddressTokens data={data} /> : null}
      </section>
    </>
  );
}
