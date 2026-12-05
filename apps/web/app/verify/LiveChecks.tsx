"use client";

import { useEffect, useState } from "react";
import { MAINNET, TOKEN } from "@/lib/site";
import { VERIFY } from "@/lib/verify";

type Reading = { label: string; value: string; ok: boolean | null; note?: string };

const ROBINHOOD_RPC = "https://rpc.mainnet.chain.robinhood.com";

async function rpc(url: string, method: string, params: unknown[]): Promise<string> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = (await res.json()) as { result?: string; error?: { message: string } };
  if (typeof json.result !== "string") throw new Error(json.error?.message ?? "no result");
  return json.result;
}

function mrv(weiHex: string): string {
  // Rounded to two decimals so the figure matches the expected values printed on the page.
  const cents = (BigInt(weiHex) + 5n * 10n ** 15n) / 10n ** 16n;
  const whole = cents / 100n;
  const frac = (cents % 100n).toString().padStart(2, "0");
  return `${whole.toLocaleString("en-US")}.${frac} MRV`;
}

const balanceOf = (address: string) => `0x70a08231${address.slice(2).toLowerCase().padStart(64, "0")}`;

export function LiveChecks() {
  const [rows, setRows] = useState<Reading[] | null>(null);
  const [readAt, setReadAt] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const out: Reading[] = [];
      const attempt = async (label: string, run: () => Promise<Reading>) => {
        try {
          out.push(await run());
        } catch {
          out.push({ label, value: "could not read from this browser", ok: null, note: "run the command below instead" });
        }
      };
      let vaultWei: bigint | null = null;
      let supplyWei: bigint | null = null;
      await attempt("Native vault balance (Minerva)", async () => {
        const hex = await rpc(MAINNET.rpc, "eth_getBalance", [VERIFY.minervaVault, "latest"]);
        vaultWei = BigInt(hex);
        return { label: "Native vault balance (Minerva)", value: mrv(hex), ok: vaultWei > 0n };
      });
      await attempt("Code at the vault address", async () => {
        const code = await rpc(MAINNET.rpc, "eth_getCode", [VERIFY.minervaVault, "latest"]);
        const size = (code.length - 2) / 2;
        return { label: "Code at the vault address", value: `${size.toLocaleString("en-US")} bytes`, ok: size > 0 };
      });
      await attempt("ERC-20 total supply (Robinhood Chain)", async () => {
        const hex = await rpc(ROBINHOOD_RPC, "eth_call", [{ to: TOKEN.address, data: "0x18160ddd" }, "latest"]);
        supplyWei = BigInt(hex);
        return { label: "ERC-20 total supply (Robinhood Chain)", value: mrv(hex), ok: true };
      });
      await attempt("Liquidity vault ERC-20 balance (Robinhood Chain)", async () => {
        const hex = await rpc(ROBINHOOD_RPC, "eth_call", [{ to: TOKEN.address, data: balanceOf(VERIFY.robinhoodVault) }, "latest"]);
        return { label: "Liquidity vault ERC-20 balance (Robinhood Chain)", value: mrv(hex), ok: true };
      });
      if (vaultWei !== null && supplyWei !== null) {
        const released = (supplyWei as bigint) - (vaultWei as bigint);
        out.push({ label: "Native MRV released so far (supply minus vault)", value: mrv(`0x${released.toString(16)}`), ok: released >= 0n });
      }
      await attempt("ML-DSA-65 precompile, valid signature", async () => {
        const req = (await (await fetch(VERIFY.callJson)).json()) as { params: unknown[] };
        const result = await rpc(MAINNET.rpc, "eth_call", req.params);
        return { label: "ML-DSA-65 precompile, valid signature", value: result.endsWith("1") ? "returns true" : `returns ${result}`, ok: result.endsWith("1") };
      });
      await attempt("ML-DSA-65 precompile, tampered message", async () => {
        const req = (await (await fetch(VERIFY.callJsonTampered)).json()) as { params: unknown[] };
        const result = await rpc(MAINNET.rpc, "eth_call", req.params);
        return { label: "ML-DSA-65 precompile, tampered message", value: /^0x0+$/.test(result) ? "returns false" : `returns ${result}`, ok: /^0x0+$/.test(result) };
      });
      if (!cancelled) {
        setRows(out);
        setReadAt(new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="panel p-6 md:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="eyebrow">Read by your browser, just now</h2>
        <p className="mono text-[11px] uppercase tracking-[0.18em] text-ink-3">{rows ? `read ${readAt}` : "reading…"}</p>
      </div>
      <dl className="mt-5 divide-y divide-line-soft">
        {(rows ?? VERIFY.expected.map((e): Reading => ({ label: e.label, value: "…", ok: null }))).map((r) => (
          <div key={r.label} className="grid gap-1 py-3 sm:grid-cols-12">
            <dt className="text-[14px] text-ink-2 sm:col-span-6">{r.label}</dt>
            <dd className="mono text-[13px] sm:col-span-6 sm:text-right">
              <span className={r.ok === null ? "text-ink-3" : r.ok ? "text-ok" : "text-warn"}>{r.value}</span>
              {r.note ? <span className="block text-[12px] text-ink-3">{r.note}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-[13px] text-ink-3">
        Calls go from your browser straight to the public RPC endpoints, not through this site. The expected values are listed below with the date they were last read.
      </p>
    </div>
  );
}
