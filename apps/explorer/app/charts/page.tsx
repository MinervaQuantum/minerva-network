"use client";

import { useState } from "react";
import { endpoints } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { compactNumber, toMrv, toMrvAuto } from "@/lib/format";
import { Chart, ChartTable, compactTick, type Series } from "@/components/Charts";
import { ErrorNote, PageHead, Panel, Toggle } from "@/components/Ui";

const RANGES = [30, 90, 365];

export default function ChartsPage() {
  const [days, setDays] = useState(30);
  const [tables, setTables] = useState(false);
  const daily = useAsync(() => endpoints.daily(days), [days], 120_000);
  const rows = daily.data?.days ?? [];
  const labels = rows.map((d) => d.day);
  const mrv = (v: number) => (v === 0 ? "0" : v < 0.001 ? v.toExponential(1) : v.toFixed(v < 1 ? 4 : 2));
  const sec = (v: number) => `${v.toFixed(1)} s`;

  const charts: Array<{ title: string; series: Series[]; format?: (v: number) => string; stacked?: boolean; kind?: "bar" | "line"; headline?: string }> = [
    { title: "Blocks per day", series: [{ name: "Blocks", color: "var(--series-1)", values: rows.map((d) => d.blocks) }], headline: compactNumber(rows.reduce((a, d) => a + d.blocks, 0)) },
    {
      title: "Transactions per day",
      stacked: true,
      series: [
        { name: "Post-quantum (0x4d)", color: "var(--series-1)", values: rows.map((d) => d.pqTransactions) },
        { name: "Legacy / EIP-1559", color: "var(--series-2)", values: rows.map((d) => d.transactions - d.pqTransactions) },
      ],
      headline: compactNumber(rows.reduce((a, d) => a + d.transactions, 0)),
    },
    { title: "Gas used per day", series: [{ name: "Gas used", color: "var(--series-1)", values: rows.map((d) => d.gasUsed) }], headline: compactNumber(rows.reduce((a, d) => a + d.gasUsed, 0)) },
    {
      title: "Burned base fees per day (70 % of base fees, in gwei)",
      series: [{ name: "Burned (gwei)", color: "var(--series-1)", values: rows.map((d) => Number(d.burnedWei) / 1e9) }],
      format: mrv,
      headline: toMrvAuto(rows.reduce((a, d) => a + BigInt(d.burnedWei), 0n)),
    },
    { title: "Average block time", kind: "line", series: [{ name: "Seconds", color: "var(--series-1)", values: rows.map((d) => d.avgBlockTimeSeconds ?? 0) }], format: sec },
    { title: "Average difficulty", kind: "line", series: [{ name: "Difficulty", color: "var(--series-1)", values: rows.map((d) => Number(d.avgDifficulty ?? 0)) }] },
    { title: "New addresses per day", series: [{ name: "New addresses", color: "var(--series-1)", values: rows.map((d) => d.newAddresses) }], headline: compactNumber(rows.reduce((a, d) => a + d.newAddresses, 0)) },
    { title: "Token transfers per day", series: [{ name: "Token transfers", color: "var(--series-1)", values: rows.map((d) => d.tokenTransfers) }], headline: compactNumber(rows.reduce((a, d) => a + d.tokenTransfers, 0)) },
  ];

  return (
    <>
      <PageHead eyebrow="Charts" title="Network charts" lede="Daily aggregates from the indexer. Days are UTC. Hover a chart for exact values, or switch to tables." />
      <div className="ex-row-between">
        <div className="ex-chips" role="group" aria-label="Range">
          {RANGES.map((r) => (
            <button key={r} type="button" className="ex-chip" data-active={days === r || undefined} onClick={() => setDays(r)}>
              Last {r} days
            </button>
          ))}
        </div>
        <Toggle open={tables} onToggle={() => setTables((v) => !v)} labels={["Show as tables", "Show as charts"]} />
      </div>
      <ErrorNote error={daily.error && !daily.data ? daily.error : null} what="daily statistics" />
      <div className="ex-grid-2" style={{ opacity: daily.loading && daily.data ? 0.6 : 1 }}>
        {charts.map((c) => (
          <Panel key={c.title}>
            {tables ? (
              <>
                <span className="ex-h3">{c.title}</span>
                <ChartTable labels={labels} series={c.series} format={c.format ?? compactTick} />
              </>
            ) : (
              <Chart title={c.title} headline={c.headline} labels={labels} series={c.series} format={c.format} stacked={c.stacked} kind={c.kind} height={220} />
            )}
          </Panel>
        ))}
      </div>
    </>
  );
}
