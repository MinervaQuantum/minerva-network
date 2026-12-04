/**
 * Writes gitbook/reference/roadmap.md from lib/roadmap.ts so the documentation site carries the
 * same roadmap as the website. Run after every roadmap edit: pnpm roadmap:md
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { CHANGELOG_URL, CHANGES, HORIZONS, NOT_PROMISED, ROADMAP_UPDATED, SHIPPED, STAGES, UPGRADES, itemsIn, type Horizon } from "../lib/roadmap";
import { MAINNET, SITE_URL } from "../lib/site";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const abs = (href: string) => (href.startsWith("/") ? `${SITE_URL}${href}` : href);

const lines: string[] = [];
const out = (s = "") => lines.push(s);

out("# Roadmap");
out();
out(`Updated ${longDate(ROADMAP_UPDATED)}. This page is generated from the same data as [minervachain.org/roadmap](${SITE_URL}/roadmap/).`);
out();
out("Mainnet has been live since " + longDate(MAINNET.launchedOn) + ". The roadmap lists the work in order and says what done means for each item. It carries no dates for anything that is not scheduled.");
out();
out("## Where the network stands");
out();
for (const s of STAGES) out(`${s.n}. **${s.title}** (${s.label.toLowerCase()}). ${s.body}`);
out();

for (const horizon of ["now", "next", "later"] as Horizon[]) {
  const items = itemsIn(horizon);
  out(`## ${HORIZONS[horizon].heading}`);
  out();
  out(HORIZONS[horizon].note);
  out();
  for (const item of items) {
    out(`### ${item.title}`);
    out();
    out(`*${item.track}${item.flag ? ` · ${item.flag}` : ""}.* ${item.outcome}`);
    out();
    if (item.done) {
      out(`**Done when:** ${item.done}`);
      out();
    }
    if (item.link) {
      out(`[${item.link.label}](${abs(item.link.href)})`);
      out();
    }
  }
}

out("## Network upgrades");
out();
const next = UPGRADES.scheduled[0];
out(next ? `**${next.name} activates at block ${next.block}**, carried by release ${next.release}. Update before the block.` : "**No network upgrade is scheduled.**");
out();
out(UPGRADES.rule);
out();
out("| | |");
out("| --- | --- |");
for (const [k, v] of UPGRADES.facts) out(`| ${k} | ${v} |`);
out();

out("## Shipped");
out();
out(`Newest first. Every line links to something you can check. The full record is in the [changelog](${CHANGELOG_URL}).`);
out();
out("| Date | What | Proof |");
out("| --- | --- | --- |");
for (const e of SHIPPED) out(`| ${e.date} | ${e.title} | [${e.proof.label}](${abs(e.proof.href)}) |`);
out();

out("## What this roadmap does not promise");
out();
for (const n of NOT_PROMISED) out(`* ${n}`);
out();

out("## Changes to this page");
out();
for (const c of CHANGES) out(`* ${c.date}: ${c.text}`);
out();

const target = resolve(__dirname, "../../../../gitbook/reference/roadmap.md");
writeFileSync(target, lines.join("\n"));
console.log(`wrote ${target} (${lines.length} lines)`);
