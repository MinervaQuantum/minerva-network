"use client";

import { useCallback, useEffect, useState } from "react";
import { MAINNET } from "@/lib/site";

interface Stats {
  height: number;
  intervalSeconds: number | null;
  sampleBlocks: number;
  peers: number;
  fetchedAt: Date;
}

type State =
  | { kind: "loading" }
  | { kind: "ok"; stats: Stats }
  | { kind: "error"; message: string; at: Date; last?: Stats };

const SAMPLE = 30;

async function rpc<T>(method: string, params: unknown[], signal: AbortSignal): Promise<T> {
  const response = await fetch(MAINNET.rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = (await response.json()) as { result?: T; error?: { message?: string } };
  if (payload.error) throw new Error(payload.error.message ?? `${method} failed`);
  return payload.result as T;
}

function utc(date: Date): string {
  return date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export function NetworkStats({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const heightHex = await rpc<string>("eth_blockNumber", [], controller.signal);
      const height = parseInt(heightHex, 16);
      const from = Math.max(0, height - SAMPLE);
      const [latest, earlier, peersHex] = await Promise.all([
        rpc<{ timestamp: string }>("eth_getBlockByNumber", [heightHex, false], controller.signal),
        rpc<{ timestamp: string }>("eth_getBlockByNumber", [`0x${from.toString(16)}`, false], controller.signal),
        rpc<string>("net_peerCount", [], controller.signal),
      ]);
      const span = height - from;
      const intervalSeconds =
        span > 0 ? (parseInt(latest.timestamp, 16) - parseInt(earlier.timestamp, 16)) / span : null;
      setState({
        kind: "ok",
        stats: { height, intervalSeconds, sampleBlocks: span, peers: parseInt(peersHex, 16), fetchedAt: new Date() },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "request failed";
      setState((previous) => ({
        kind: "error",
        message,
        at: new Date(),
        last: previous.kind === "ok" ? previous.stats : previous.kind === "error" ? previous.last : undefined,
      }));
    } finally {
      clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 30_000);
    return () => clearInterval(id);
  }, [load]);

  if (compact) {
    return (
      <span className="mono text-[13px] text-ink-2">
        {state.kind === "ok"
          ? `block ${state.stats.height.toLocaleString("en-US")} · as of ${utc(state.stats.fetchedAt)}`
          : state.kind === "loading"
            ? "reading the testnet RPC…"
            : `testnet RPC unreachable (${utc(state.at)})`}
      </span>
    );
  }

  const stats = state.kind === "ok" ? state.stats : state.kind === "error" ? state.last : undefined;

  return (
    <div className="panel p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="eyebrow">Mainnet {MAINNET.chainId} · live reads</h3>
        <span className="mono text-[13px] text-ink-2">
          {state.kind === "ok"
            ? `as of ${utc(state.stats.fetchedAt)}`
            : state.kind === "loading"
              ? "reading…"
              : `RPC unreachable at ${utc(state.at)}${stats ? ", showing the last successful read" : ""}`}
        </span>
      </div>
      <dl className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Block height" value={stats ? stats.height.toLocaleString("en-US") : "—"} />
        <Stat
          label="Block interval"
          value={stats?.intervalSeconds != null ? `${stats.intervalSeconds.toFixed(1)} s` : "—"}
          note={stats ? `mean over the last ${stats.sampleBlocks} blocks (estimate)` : undefined}
        />
        <Stat
          label="Reporting nodes"
          value={stats ? String(MAINNET.operatorNodes + stats.peers) : "—"}
          note={stats ? `${MAINNET.operatorNodes} operator nodes + ${stats.peers} connected peer${stats.peers === 1 ? "" : "s"}` : undefined}
        />
        <Stat label="Source" value="testnet RPC" note="eth_blockNumber, eth_getBlockByNumber, net_peerCount; refreshed every 30 s" />
      </dl>
      {state.kind === "error" ? (
        <p className="mono mt-5 text-[13px] text-warn">
          Last request failed: {state.message}. Figures above are not current.
        </p>
      ) : null}
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className="mt-2 font-display text-3xl">{value}</dd>
      {note ? <dd className="mt-1 text-[13px] text-ink-2">{note}</dd> : null}
    </div>
  );
}
