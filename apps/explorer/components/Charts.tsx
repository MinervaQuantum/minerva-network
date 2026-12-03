"use client";

// Small SVG charts following the dataviz method: thin marks, 4px rounded data-ends at the top only,
// 2px lines, hairline solid gridlines, text in text tokens, one y-axis, hover tooltip listing every
// series at the hovered x, legend only for two or more series.
import { useId, useMemo, useRef, useState, type ReactNode } from "react";

export interface Series {
  name: string;
  values: number[];
  color: string; // a CSS var() token
}

export interface ChartProps {
  labels: string[]; // x categories (days)
  series: Series[];
  format?: (v: number) => string;
  height?: number;
  title?: ReactNode;
  headline?: ReactNode;
  stacked?: boolean;
  kind?: "bar" | "line";
}

const W = 640;
const PAD = { top: 10, right: 12, bottom: 26, left: 44 };

function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0];
  const rough = max / count;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? pow * 10;
  const topTick = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= topTick + step * 0.001; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

export function compactTick(v: number): string {
  if (v >= 1e9) return `${(v / 1e9).toFixed(v % 1e9 ? 1 : 0)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(v % 1e6 ? 1 : 0)}M`;
  if (v >= 10_000) return `${(v / 1e3).toFixed(v % 1e3 ? 1 : 0)}K`;
  if (Number.isInteger(v)) return v.toLocaleString("en-US");
  return v.toFixed(v < 10 ? 2 : 1);
}

export function dayLabel(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function Chart({ labels, series, format = compactTick, height = 200, title, headline, stacked = false, kind = "bar" }: ChartProps) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const n = labels.length;
  const plotW = W - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;

  const totals = useMemo(() => labels.map((_, i) => (stacked ? series.reduce((a, s) => a + (s.values[i] ?? 0), 0) : Math.max(...series.map((s) => s.values[i] ?? 0)))), [labels, series, stacked]);
  const max = Math.max(0, ...totals);
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const slot = n > 0 ? plotW / n : plotW;
  const barW = Math.min(24, Math.max(2, slot - 2));
  const x = (i: number) => PAD.left + slot * i + slot / 2;

  const labelEvery = Math.max(1, Math.ceil(n / 6));

  if (n === 0) {
    return (
      <div className="ex-chart">
        {title ? <div className="ex-chart-title"><span className="ex-h3">{title}</span></div> : null}
        <div className="ex-empty">No data for this range yet.</div>
      </div>
    );
  }

  return (
    <div className="ex-chart">
      {title || headline ? (
        <div className="ex-chart-title">
          <span className="ex-h3">{title}</span>
          {headline ? <span className="ex-chart-value">{headline}</span> : null}
        </div>
      ) : null}
      <div
        className="ex-chart-wrap"
        ref={wrapRef}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(event) => {
          const rect = wrapRef.current?.getBoundingClientRect();
          if (!rect) return;
          const px = ((event.clientX - rect.left) / rect.width) * W;
          const i = Math.round((px - PAD.left - slot / 2) / slot);
          setHover(i >= 0 && i < n ? i : null);
        }}
      >
        <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-labelledby={`${id}-title`}>
          <title id={`${id}-title`}>{typeof title === "string" ? title : "chart"}</title>
          {ticks.map((t) => (
            <g key={t}>
              <line className="ex-grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="ex-axis" x={PAD.left - 8} y={y(t) + 4} textAnchor="end">
                {format(t)}
              </text>
            </g>
          ))}
          {labels.map((label, i) =>
            i % labelEvery === 0 || i === n - 1 ? (
              <text key={label} className="ex-axis" x={x(i)} y={height - 8} textAnchor="middle">
                {dayLabel(label)}
              </text>
            ) : null,
          )}
          {kind === "bar"
            ? labels.map((_, i) => {
                let acc = 0;
                return series.map((s, si) => {
                  const v = s.values[i] ?? 0;
                  const base = stacked ? acc : 0;
                  acc += v;
                  if (v <= 0) return null;
                  const yTop = y(base + v);
                  const yBase = y(base);
                  const h = Math.max(0, yBase - yTop - (stacked && si > 0 ? 2 : 0));
                  const isTop = !stacked || si === series.length - 1 || series.slice(si + 1).every((o) => (o.values[i] ?? 0) <= 0);
                  const r = Math.min(4, barW / 2, h);
                  const xl = x(i) - barW / 2;
                  const yb = yBase - (stacked && si > 0 ? 2 : 0);
                  const path = isTop
                    ? `M${xl},${yb} V${yTop + r} Q${xl},${yTop} ${xl + r},${yTop} H${xl + barW - r} Q${xl + barW},${yTop} ${xl + barW},${yTop + r} V${yb} Z`
                    : `M${xl},${yb} V${yTop} H${xl + barW} V${yb} Z`;
                  return <path key={`${si}-${i}`} d={path} fill={s.color} opacity={hover === null || hover === i ? 1 : 0.55} />;
                });
              })
            : series.map((s) => {
                const d = s.values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(v ?? 0)}`).join(" ");
                const area = `${d} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`;
                return (
                  <g key={s.name}>
                    <path d={area} fill={s.color} opacity={0.1} />
                    <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                    {hover !== null ? <circle cx={x(hover)} cy={y(s.values[hover] ?? 0)} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} /> : null}
                  </g>
                );
              })}
          {hover !== null && kind === "line" ? <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--line)" strokeWidth={1} /> : null}
          <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="transparent" />
        </svg>
        {hover !== null ? (
          <div className="ex-tooltip" style={{ left: `${Math.min(92, Math.max(2, (x(hover) / W) * 100))}%`, top: 0, transform: x(hover) > W * 0.7 ? "translateX(-100%)" : undefined }}>
            <strong>{dayLabel(labels[hover]!)}</strong>
            {series.map((s) => (
              <div className="row" key={s.name}>
                <span>
                  <i className="key" style={{ background: s.color }} />
                  {s.name}
                </span>
                <strong>{format(s.values[hover] ?? 0)}</strong>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      {series.length > 1 ? (
        <div className="ex-legend">
          {series.map((s) => (
            <span key={s.name}>
              <i className={kind === "line" ? "line" : ""} style={{ background: s.color }} /> {s.name}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Tabular alternative to a chart (accessibility, and the values a chart does not label). */
export function ChartTable({ labels, series, format = compactTick }: { labels: string[]; series: Series[]; format?: (v: number) => string }) {
  return (
    <div className="ex-tablewrap">
      <table className="ex-table">
        <thead>
          <tr>
            <th>Day</th>
            {series.map((s) => (
              <th key={s.name} className="num">
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels
            .map((label, i) => (
              <tr key={label}>
                <td data-label="Day">{label}</td>
                {series.map((s) => (
                  <td key={s.name} className="num" data-label={s.name}>
                    {format(s.values[i] ?? 0)}
                  </td>
                ))}
              </tr>
            ))
            .reverse()}
        </tbody>
      </table>
    </div>
  );
}
