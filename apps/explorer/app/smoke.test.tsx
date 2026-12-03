import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Chart, ChartTable, compactTick, dayLabel } from "../components/Charts";
import { KV, PageHead, StatusPill, Tag, TypeBadge } from "../components/Ui";
import { absoluteTime, isAddress, isHash, percent, timeAgo, toMrv, toUnits, truncate } from "../lib/format";

// formatting helpers
assert.equal(toMrv(1_500_000_000_000_000_000n), "1.5");
assert.equal(toMrv("0x0"), "0");
assert.equal(toUnits("1234567", 6, 6), "1.234567");
assert.equal(toUnits("1234567", 6), "1.2345");
assert.equal(truncate("0x23ab7339a99c0b892e4f909f5d514368221a6c5180f3d2c0ad5ace2e65f4e692"), "0x23ab…e692");
assert.equal(percent(25n, 100n), "25.00%");
assert.ok(isAddress("0xda32fDd8f5C7B867f21FB5743EB06E779Afc4abF"));
assert.ok(!isAddress("0x1234"));
assert.ok(isHash("0x23ab7339a99c0b892e4f909f5d514368221a6c5180f3d2c0ad5ace2e65f4e692"));
assert.equal(timeAgo(1_000, (1_000 + 90) * 1000), "1m ago");
assert.match(absoluteTime("2026-12-03T12:51:50.796Z"), /^2026-12-03 12:51:50 UTC$/);
assert.equal(compactTick(1_250_000), "1.3M");
assert.equal(dayLabel("2026-12-03"), "Dec 3");

// pure components
const head = renderToStaticMarkup(React.createElement(PageHead, { eyebrow: "Block", title: "Block #1", lede: "lede" }));
assert.match(head, /Block #1/);
assert.match(head, /ex-eyebrow/);
const kv = renderToStaticMarkup(React.createElement(KV, { rows: [["Key", "Value"], null, ["Other", "Thing"]] }));
assert.match(kv, /Key/);
assert.match(kv, /Thing/);
assert.match(renderToStaticMarkup(React.createElement(StatusPill, { success: true })), /Success/);
assert.match(renderToStaticMarkup(React.createElement(StatusPill, { success: false })), /Failed/);
assert.match(renderToStaticMarkup(React.createElement(TypeBadge, { type: 0x4d, label: "MinervaPQTxV1" })), /MinervaPQTxV1/);
assert.match(renderToStaticMarkup(React.createElement(Tag, { tone: "ok", children: "contract" })), /contract/);

// charts: SVG with one bar per label, legend only for two or more series, table view lists every value
const labels = ["2026-12-01", "2026-12-02", "2026-12-03"];
const one = renderToStaticMarkup(React.createElement(Chart, { title: "Blocks per day", labels, series: [{ name: "Blocks", color: "var(--series-1)", values: [10, 20, 30] }] }));
assert.match(one, /<svg/);
assert.ok(!/ex-legend/.test(one), "single series must not render a legend");
const two = renderToStaticMarkup(
  React.createElement(Chart, {
    title: "Transactions per day",
    labels,
    stacked: true,
    series: [
      { name: "PQ", color: "var(--series-1)", values: [1, 2, 3] },
      { name: "Legacy", color: "var(--series-2)", values: [4, 5, 6] },
    ],
  }),
);
assert.match(two, /ex-legend/);
assert.match(two, /PQ/);
assert.match(two, /Legacy/);
const empty = renderToStaticMarkup(React.createElement(Chart, { title: "Empty", labels: [], series: [{ name: "x", color: "var(--series-1)", values: [] }] }));
assert.match(empty, /No data/i);
const table = renderToStaticMarkup(React.createElement(ChartTable, { labels, series: [{ name: "Blocks", color: "var(--series-1)", values: [10, 20, 30] }] }));
assert.match(table, /<table/);
assert.match(table, /30/);

// no em-dashes in rendered copy
for (const html of [head, kv, one, two, empty, table]) assert.ok(!html.includes("—"), "em-dash found in UI copy");

console.log("@minerva/explorer smoke tests passed");
