"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { endpoints } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { formatInt } from "@/lib/format";
import { SearchBox } from "./SearchBox";
import { XLink } from "./Links";

const LINKS = [
  { href: "/blocks", label: "Blocks" },
  { href: "/txs", label: "Transactions" },
  { href: "/accounts", label: "Accounts" },
  { href: "/tokens", label: "Tokens" },
  { href: "/contracts", label: "Contracts" },
  { href: "/proofs", label: "Proofs" },
  { href: "/charts", label: "Charts" },
  { href: "/api", label: "API" },
];

export function Wordmark() {
  return (
    <Link href="/" className="ex-wordmark" aria-label="Minerva Explorer home">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <circle cx="11" cy="11" r="9.5" fill="none" stroke="var(--accent)" strokeWidth="1.5" />
        <path d="M6 15 L11 6 L16 15" fill="none" stroke="var(--ink)" strokeWidth="1.5" />
      </svg>
      Minerva Explorer
    </Link>
  );
}

export function IndexerPill() {
  const status = useAsync(() => endpoints.status(), [], 10_000);
  if (status.error && !status.data) {
    return (
      <span className="ex-pill bad" title={status.error}>
        <i className="ex-dot" /> Indexer unreachable
      </span>
    );
  }
  if (!status.data) return <span className="ex-pill">Connecting…</span>;
  const lag = Math.max(0, (status.data.head ?? status.data.lastIndexedBlock) - status.data.lastIndexedBlock);
  const tone = status.error ? "bad" : lag > 50 ? "warn" : "ok";
  return (
    <span className="ex-pill" title={`Chain head ${formatInt(status.data.head)}, indexed ${formatInt(status.data.lastIndexedBlock)}${status.data.lastError ? `; last error: ${status.data.lastError}` : ""}`}>
      <Link href={`/block/${status.data.lastIndexedBlock}`} className="mono">
        #{formatInt(status.data.lastIndexedBlock)}
      </Link>
      <span className={tone} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <i className="ex-dot" /> {status.error ? "Indexer stale" : lag > 50 ? `Syncing · lag ${formatInt(lag)}` : `Indexer online · lag ${lag}`}
      </span>
    </span>
  );
}

export function TopNav() {
  const pathname = usePathname() ?? "/";
  return (
    <header className="ex-nav">
      <div className="ex-wrap ex-nav-row">
        <Wordmark />
        <nav aria-label="Explorer sections" className="ex-navlinks">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} data-active={pathname.startsWith(link.href) || undefined}>
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ex-nav-right">
          {pathname !== "/" ? <SearchBox compact /> : null}
          <IndexerPill />
          <XLink compact />
        </div>
      </div>
    </header>
  );
}
