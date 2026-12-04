"use client";

import { useState } from "react";

/** A shortened value with a copy button; the full value goes to the clipboard. */
export function CopyInline({ value, display }: { value: string; display: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* the title attribute still exposes the full value */
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <span title={value}>{display}</span>
      <button
        type="button"
        onClick={copy}
        className="mono rounded-sm border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-[0.14em] text-ink-2 transition-colors hover:text-ink"
        aria-label={`Copy ${value}`}
      >
        {copied ? "copied" : "copy"}
      </button>
    </span>
  );
}
