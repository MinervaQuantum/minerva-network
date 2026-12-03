"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, endpoints, type Verified } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { isAddress } from "@/lib/format";
import { INDEXER_URL } from "@/lib/config";
import { Hash } from "@/components/Hash";
import { KV, PageHead, Panel } from "@/components/Ui";

function VerifyForm() {
  const search = useSearchParams();
  const [address, setAddress] = useState(search.get("address") ?? "");
  const [compiler, setCompiler] = useState("0.8.24");
  const [name, setName] = useState("");
  const [input, setInput] = useState("");
  const [args, setArgs] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Verified | null>(null);
  const [error, setError] = useState<{ message: string; details?: unknown } | null>(null);
  const compilers = useAsync(() => endpoints.compilers(), []);
  const releases = compilers.data ? Object.keys(compilers.data.releases).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })) : [];

  useEffect(() => {
    const fromQuery = search.get("address");
    if (fromQuery) setAddress(fromQuery);
  }, [search]);

  async function submit() {
    setError(null);
    setResult(null);
    if (!isAddress(address)) return setError({ message: "Enter the 20-byte contract address." });
    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch (e) {
      return setError({ message: `The standard JSON input does not parse: ${e instanceof Error ? e.message : String(e)}` });
    }
    setBusy(true);
    try {
      const { verified } = await endpoints.verify(address.toLowerCase(), { compilerVersion: compiler, contractName: name.trim(), standardJsonInput: parsed, constructorArgs: args.trim() || undefined });
      setResult(verified);
    } catch (e) {
      if (e instanceof ApiError) setError({ message: e.message, details: (e.body as { details?: unknown } | undefined)?.details });
      else setError({ message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ex-grid-2">
      <Panel title="Submit source">
        <form
          className="ex-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="ex-field">
            <label htmlFor="v-address">Contract address</label>
            <input id="v-address" className="ex-control mono" value={address} onChange={(e) => setAddress(e.target.value.trim())} placeholder="0x…" spellCheck={false} />
          </div>
          <div className="ex-field">
            <label htmlFor="v-compiler">Compiler release</label>
            {releases.length ? (
              <select id="v-compiler" className="ex-control" value={compiler} onChange={(e) => setCompiler(e.target.value)}>
                {releases.map((r) => (
                  <option key={r} value={r}>
                    {r} {compilers.data?.latestRelease === r ? "(latest)" : ""}
                  </option>
                ))}
              </select>
            ) : (
              <input id="v-compiler" className="ex-control mono" value={compiler} onChange={(e) => setCompiler(e.target.value)} placeholder="0.8.24" />
            )}
            <span className="ex-small dim">Only release builds are accepted (no nightlies). Foundry projects in this repository use 0.8.24.</span>
          </div>
          <div className="ex-field">
            <label htmlFor="v-name">Contract name</label>
            <input id="v-name" className="ex-control mono" value={name} onChange={(e) => setName(e.target.value)} placeholder="src/MinervaNativeBridgeVault.sol:MinervaNativeBridgeVault" spellCheck={false} />
            <span className="ex-small dim">"path:Name" as in the standard JSON sources, or just the contract name.</span>
          </div>
          <div className="ex-field">
            <label htmlFor="v-input">Solidity standard JSON input</label>
            <textarea id="v-input" className="ex-control" value={input} onChange={(e) => setInput(e.target.value)} placeholder='{"language":"Solidity","sources":{…},"settings":{…}}' spellCheck={false} />
            <input
              type="file"
              accept="application/json,.json"
              aria-label="Upload standard JSON input"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) setInput(await file.text());
              }}
            />
          </div>
          <div className="ex-field">
            <label htmlFor="v-args">Constructor arguments (optional, ABI-encoded hex)</label>
            <input id="v-args" className="ex-control mono" value={args} onChange={(e) => setArgs(e.target.value)} placeholder="0x…" spellCheck={false} />
            <span className="ex-small dim">Recovered automatically from the creation transaction when the indexer saw it.</span>
          </div>
          <button type="submit" className="ex-btn primary" disabled={busy}>
            {busy ? "Compiling and comparing…" : "Verify"}
          </button>
        </form>
        {error ? (
          <div className="ex-note bad" role="alert">
            <strong>{error.message}</strong>
            {error.details ? <pre className="ex-pre" style={{ marginTop: 8 }}>{typeof error.details === "string" ? error.details : JSON.stringify(error.details, null, 2)}</pre> : null}
          </div>
        ) : null}
        {result ? (
          <div className="ex-note ok" role="status">
            <div className="ex-stack-8">
              <strong>Verified: {result.name} ({result.match} match)</strong>
              <KV
                rows={[
                  ["Address", <Hash value={result.address} full />],
                  ["Compiler", <span className="mono">{result.compilerVersion}</span>],
                  ["Source file", result.sourcePath],
                  result.constructorArgs ? ["Constructor args", <span className="mono break">{result.constructorArgs}</span>] : null,
                ]}
              />
              <Link href={`/address/${result.address}`}>Open the contract page →</Link>
            </div>
          </div>
        ) : null}
      </Panel>
      <Panel title="How verification works">
        <p className="ex-small" style={{ color: "var(--ink-2)" }}>
          The indexer downloads the requested solc release, compiles your standard JSON input, masks immutable references, and compares the result with the code at the address (eth_getCode). A full match is byte-exact. A
          partial match means only the CBOR metadata trailer differs. Nothing is trusted from the submission except the source text, which is stored and shown once the bytecode matches.
        </p>
        <p className="ex-small" style={{ color: "var(--ink-2)" }}>Foundry prints the exact input the compiler needs:</p>
        <pre className="ex-pre">forge verify-contract --show-standard-json-input {address || "<address>"} {name || "src/File.sol:Name"} &gt; input.json</pre>
        <p className="ex-small" style={{ color: "var(--ink-2)" }}>Or call the API directly:</p>
        <pre className="ex-pre">{`curl -X POST ${INDEXER_URL}/contracts/${address || "<address>"}/verify \\
  -H 'content-type: application/json' \\
  -d '{"compilerVersion":"${compiler}","contractName":"${name || "src/File.sol:Name"}","standardJsonInput":'"$(cat input.json)"'}'`}</pre>
        <p className="ex-small dim">Limits: 3 MiB of sources, 20 attempts per client per hour. Minerva system contracts (0x…0201 to 0x…0205) and the bridge contracts use solc 0.8.24, optimizer 200 runs, EVM london, metadata hash none.</p>
      </Panel>
    </section>
  );
}

export default function VerifyPage() {
  return (
    <>
      <PageHead eyebrow="Contracts" title="Verify a contract" lede="Publish the source of a deployed contract. Anyone can submit; the bytecode has to match." />
      <Suspense fallback={<p className="dim">Loading…</p>}>
        <VerifyForm />
      </Suspense>
    </>
  );
}
