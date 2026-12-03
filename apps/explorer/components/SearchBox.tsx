"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { endpoints } from "@/lib/api";
import { isAddress, isBlockNumber, isHash } from "@/lib/format";

export function SearchBox({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function go(raw: string) {
    const q = raw.trim();
    if (!q) return;
    setHint(null);
    if (isBlockNumber(q)) return router.push(`/block/${q}`);
    if (isAddress(q)) return router.push(`/address/${q.toLowerCase()}`);
    setBusy(true);
    try {
      const { results } = await endpoints.search(q);
      const first = results[0];
      if (!first) {
        if (isHash(q)) return router.push(`/tx/${q.toLowerCase()}`); // the tx page falls back to the RPC
        setHint(`Nothing matches "${q}". Try a block number, a hash, an address or a token symbol.`);
        return;
      }
      if (first.type === "block") return router.push(`/block/${first.id}`);
      if (first.type === "transaction") return router.push(`/tx/${first.id}`);
      if (first.type === "token") return router.push(`/token/${first.id}`);
      return router.push(`/address/${first.id}`);
    } catch (error) {
      if (isHash(q)) return router.push(`/tx/${q.toLowerCase()}`);
      setHint(`Search failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className={compact ? "ex-stack-8 ex-search-compact" : "ex-stack-8"}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        void go(value);
      }}
      style={compact ? undefined : { width: "100%" }}
    >
      <div className={`ex-search${compact ? "" : " large"}`}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="5" fill="none" stroke="var(--ink-3)" strokeWidth="1.5" />
          <path d="M11 11 L14.5 14.5" stroke="var(--ink-3)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <input
          aria-label="Search by block, transaction hash, address or token"
          placeholder={compact ? "Block, tx hash, address" : "Search by block number, transaction hash, address, token or PQ key commitment"}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
        <button type="submit" disabled={busy}>
          {busy ? "…" : "Search"}
        </button>
      </div>
      {hint ? <p className="ex-search-hint">{hint}</p> : null}
    </form>
  );
}
