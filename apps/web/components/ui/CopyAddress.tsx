"use client";

import { useState } from "react";

export function CopyAddress({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 1800);
  }

  return (
    <div className="flex flex-col gap-2 rounded-sm border border-line bg-navy p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="mono text-[11px] uppercase tracking-[0.14em] text-ink-2">{label}</p>
        <p className="mono mt-1 break-all text-[13px] sm:text-[14px]">{value}</p>
      </div>
      <button
        type="button"
        onClick={copy}
        className="mono shrink-0 rounded-sm border border-line px-3 py-2 text-[11px] uppercase tracking-[0.14em] transition-colors hover:bg-surface"
        aria-live="polite"
      >
        {state === "copied" ? "Copied" : state === "failed" ? "Select and copy" : "Copy"}
      </button>
    </div>
  );
}
