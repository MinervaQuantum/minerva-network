import { formatUnits } from "viem";

export const MRV_DECIMALS = 18;

export function toMrv(wei: bigint | string | null | undefined, maxFrac = 4): string {
  if (wei === null || wei === undefined || wei === "") return "0";
  const v = typeof wei === "bigint" ? wei : BigInt(wei);
  const negative = v < 0n;
  const s = formatUnits(negative ? -v : v, MRV_DECIMALS);
  const [whole, frac = ""] = s.split(".");
  const wholeFmt = BigInt(whole!).toLocaleString("en-US");
  const fracTrim = frac.slice(0, maxFrac).replace(/0+$/, "");
  return `${negative ? "-" : ""}${fracTrim ? `${wholeFmt}.${fracTrim}` : wholeFmt}`;
}

/**
 * Picks the unit that keeps small amounts readable: MRV above 0.000001 MRV, otherwise gwei or wei.
 * Testnet base fees are a few wei, so burned totals are far below one MRV.
 */
export function toMrvAuto(wei: bigint | string | null | undefined, maxFrac = 6): string {
  if (wei === null || wei === undefined || wei === "") return "0 MRV";
  const v = typeof wei === "bigint" ? wei : BigInt(wei);
  const abs = v < 0n ? -v : v;
  if (abs === 0n) return "0 MRV";
  if (abs >= 10n ** 12n) return `${toMrv(v, maxFrac)} MRV`;
  if (abs >= 10n ** 9n) return `${toUnits(v, 9, 3)} gwei`;
  return `${v.toLocaleString("en-US")} wei`;
}

/** Full precision for detail pages: every non-zero decimal. */
export function toMrvExact(wei: bigint | string | null | undefined): string {
  if (wei === null || wei === undefined || wei === "") return "0";
  const v = typeof wei === "bigint" ? wei : BigInt(wei);
  const s = formatUnits(v, MRV_DECIMALS);
  const [whole, frac = ""] = s.split(".");
  const fracTrim = frac.replace(/0+$/, "");
  return fracTrim ? `${BigInt(whole!).toLocaleString("en-US")}.${fracTrim}` : BigInt(whole!).toLocaleString("en-US");
}

export function toUnits(value: bigint | string | null | undefined, decimals: number | null | undefined, maxFrac = 4): string {
  if (value === null || value === undefined) return "0";
  const v = typeof value === "bigint" ? value : BigInt(value);
  if (decimals === null || decimals === undefined) return v.toLocaleString("en-US");
  const s = formatUnits(v, decimals);
  const [whole, frac = ""] = s.split(".");
  const fracTrim = frac.slice(0, maxFrac).replace(/0+$/, "");
  return fracTrim ? `${BigInt(whole!).toLocaleString("en-US")}.${fracTrim}` : BigInt(whole!).toLocaleString("en-US");
}

export function toGwei(wei: bigint | string | null | undefined, maxFrac = 3): string {
  if (wei === null || wei === undefined) return "0";
  const v = typeof wei === "bigint" ? wei : BigInt(wei);
  const s = formatUnits(v, 9);
  const [whole, frac = ""] = s.split(".");
  const fracTrim = frac.slice(0, maxFrac).replace(/0+$/, "");
  return fracTrim ? `${whole}.${fracTrim}` : whole!;
}

export function compactNumber(n: number | string | null | undefined): string {
  if (n === null || n === undefined) return "0";
  const v = typeof n === "string" ? Number(n) : n;
  if (!Number.isFinite(v)) return String(n);
  if (Math.abs(v) >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (Math.abs(v) >= 10_000) return `${(v / 1e3).toFixed(1)}K`;
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function formatInt(n: number | string | null | undefined): string {
  if (n === null || n === undefined) return "0";
  const v = typeof n === "string" ? Number(n) : n;
  return Number.isFinite(v) ? v.toLocaleString("en-US") : String(n);
}

export function truncate(s: string | undefined | null, head = 6, tail = 4): string {
  if (!s) return "";
  if (s.length <= head + tail + 2) return s;
  return `${s.slice(0, head)}…${s.slice(-tail)}`;
}

export function isAddress(s: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(s.trim());
}
export function isHash(s: string): boolean {
  return /^0x[0-9a-fA-F]{64}$/.test(s.trim());
}
export function isBlockNumber(s: string): boolean {
  return /^\d+$/.test(s.trim());
}

export function timeAgo(unixSeconds: number | null | undefined, now = Date.now()): string {
  if (!unixSeconds) return "";
  const diff = Math.floor(now / 1000 - unixSeconds);
  if (diff < 0) return "in the future";
  if (diff < 2) return "just now";
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m ago`;
  const days = Math.floor(diff / 86400);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

export function absoluteTime(at: number | string | null | undefined): string {
  if (!at) return "";
  const date = typeof at === "number" ? new Date(at * 1000) : new Date(at);
  if (Number.isNaN(date.getTime())) return String(at);
  return date.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
}

export function seconds(n: number | null | undefined): string {
  if (n === null || n === undefined) return "n/a";
  return `${n.toFixed(n >= 10 ? 1 : 2)} s`;
}

export function hashrate(h: string | number | null | undefined): string {
  if (h === null || h === undefined) return "n/a";
  const v = Number(h);
  if (!Number.isFinite(v)) return String(h);
  if (v >= 1e12) return `${(v / 1e12).toFixed(2)} TH/s`;
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)} GH/s`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)} MH/s`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(2)} kH/s`;
  return `${v.toFixed(0)} H/s`;
}

export function percent(part: bigint | string, whole: bigint | string): string {
  const p = typeof part === "bigint" ? part : BigInt(part || "0");
  const w = typeof whole === "bigint" ? whole : BigInt(whole || "0");
  if (w === 0n) return "0%";
  const bps = (p * 10_000n) / w;
  return `${(Number(bps) / 100).toFixed(2)}%`;
}

export function bytes(n: number | null | undefined): string {
  if (n === null || n === undefined) return "n/a";
  return `${n.toLocaleString("en-US")} bytes`;
}
