"use client";

import Link from "next/link";
import { useState } from "react";
import { truncate } from "@/lib/format";

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="ex-copy"
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
      data-copied={copied || undefined}
      onClick={async (event) => {
        event.preventDefault();
        event.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        } catch {
          /* clipboard unavailable */
        }
      }}
    >
      {copied ? (
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M2.5 7.5 L5.5 10.5 L11.5 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <rect x="4.5" y="4.5" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M9.5 4.5 V3 a1 1 0 0 0 -1 -1 H3 a1 1 0 0 0 -1 1 v5.5 a1 1 0 0 0 1 1 h1.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      )}
    </button>
  );
}

interface HashProps {
  value: string | null | undefined;
  kind?: "tx" | "address" | "block" | "token" | "none";
  label?: string | null;
  full?: boolean;
  head?: number;
  tail?: number;
  copy?: boolean;
  /** Suppress the link when the current page is this item. */
  current?: boolean;
}

const KIND_PATH: Record<Exclude<HashProps["kind"], undefined | "none">, string> = { tx: "/tx/", address: "/address/", block: "/block/", token: "/token/" };

/** A hash or address: truncated monospace link, optional label tag and copy button. */
export function Hash({ value, kind = "address", label, full = false, head = 8, tail = 6, copy = true, current = false }: HashProps) {
  if (!value) return <span className="dim">none</span>;
  const text = full ? value : truncate(value, head, tail);
  const href = kind === "none" ? null : `${KIND_PATH[kind]}${value}`;
  return (
    <span className={`ex-hash${full ? " full" : ""}`} title={value}>
      {href && !current ? (
        <Link href={href}>{text}</Link>
      ) : (
        <span className="value">{text}</span>
      )}
      {label ? <span className="ex-tag accent" title={label}>{label}</span> : null}
      {copy ? <CopyButton value={value} /> : null}
    </span>
  );
}

export function BlockLink({ number }: { number: number | null | undefined }) {
  if (number === null || number === undefined) return <span className="dim">pending</span>;
  return (
    <Link href={`/block/${number}`} className="mono">
      {number.toLocaleString("en-US")}
    </Link>
  );
}
