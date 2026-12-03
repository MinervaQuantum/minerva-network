import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { CopyAddress } from "@/components/ui/CopyAddress";
import { SUPPLY, TESTNET, TOKEN, WALLET } from "@/lib/site";

export const metadata: Metadata = {
  title: "MRV token",
  description:
    "The official MRV token contract on Robinhood Chain, its supply, how it is backed by native MRV at Minerva mainnet genesis, and what is live today.",
};

const FACTS: [string, string][] = [
  ["Name", TOKEN.name],
  ["Symbol", TOKEN.symbol],
  ["Standard", "ERC-20, 18 decimals"],
  ["Chain", `${TOKEN.chain} (chain id ${TOKEN.chainId}, Arbitrum Orbit on Ethereum)`],
  ["Total supply", `${TOKEN.totalSupply} MRV, read from the contract on ${TOKEN.totalSupplyReadOn}; no mint function`],
  ["Contract", TOKEN.address],
];

const SUPPLY_ROWS: [string, string, string][] = [
  ["Bridge reserve", `${SUPPLY.bridgeReserve} MRV`, "Locked in the native bridge vault at mainnet genesis; backs every ERC-20 MRV one for one"],
  ["Mining", `${SUPPLY.mining} MRV`, "Proof-of-work issuance over sixty halving eras, unchanged"],
  ["Migration reserve", `${SUPPLY.migrationReserve} MRV`, "One-way claim programme, unchanged"],
  ["Total", `${SUPPLY.total} MRV`, "No other allocation exists"],
];

const STATUS: [string, "PLANNED" | "IMPLEMENTED" | "LOCALLY TESTED", string][] = [
  ["MRV on Robinhood Chain", "IMPLEMENTED", "The contract above is live and trading; it is the only MRV contract Minerva recognises"],
  ["Minerva public testnet (chain 77138)", "IMPLEMENTED", `Live since October 2026 at ${TESTNET.site.replace("https://", "")}; test MRV from the faucet has no value`],
  ["Bridge, Minerva testnet and Robinhood Chain Testnet", "IMPLEMENTED", "Vaults, registries and guardians (threshold 2 of 3) deployed on both testnets on 3 December 2026; test tokens only"],
  ["Minerva mainnet (chain 77139)", "PLANNED", "No genesis yet. Launch requires the bridge reserve above, a second bootnode and an external review"],
  ["Bridge with real value", "PLANNED", "Opens with mainnet: ERC-20 MRV redeems for native MRV through the bridge reserve"],
];

export default function TokenPage() {
  return (
    <>
      <PageHeader
        eyebrow="Token"
        title="MRV on Robinhood Chain"
        lede="One contract, one address. MRV trades on Robinhood Chain today as an ERC-20 and becomes the native coin of the Minerva chain at mainnet, backed one for one by a reserve locked at genesis."
        art="supply-cap"
        artCaption="Supply"
      />

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Contract</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            Check the address character by character before you trade or add the token to a wallet. Minerva has
            deployed no other MRV contract on any chain, and no contract on Ethereum, Solana or BNB Chain is ours.
          </p>
        </div>
        <div className="lg:col-span-8">
          <CopyAddress value={TOKEN.address} label={`${TOKEN.symbol} contract · ${TOKEN.chain}`} />
          <dl className="mt-6">
            {FACTS.map(([label, value]) => (
              <div key={label} className="rule grid gap-2 py-4 md:grid-cols-12">
                <dt className="font-display text-[16px] md:col-span-4">{label}</dt>
                <dd className={`text-[14px] text-ink-2 md:col-span-8 ${label === "Contract" ? "mono break-all" : ""}`}>{value}</dd>
              </div>
            ))}
          </dl>
          <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-2">
            <li>
              <a href={TOKEN.explorer} className="link arrow text-[15px]" rel="noreferrer noopener">
                Token on the Robinhood Chain explorer
              </a>
            </li>
            <li>
              <a href={TOKEN.chart} className="link arrow text-[15px]" rel="noreferrer noopener">
                Live chart on Dexscreener
              </a>
            </li>
          </ul>
        </div>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Supply and backing</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            Decided on {SUPPLY.decidedOn}. The original whitepaper named a cap of {SUPPLY.supersededCap} MRV for a chain
            with no token in circulation. The token now exists with {TOKEN.totalSupply} MRV outstanding, so the cap is
            superseded: the mainnet genesis backs that supply in full rather than leaving two numbers that disagree.
          </p>
        </div>
        <div className="lg:col-span-8">
          <dl>
            {SUPPLY_ROWS.map(([label, amount, note]) => (
              <div key={label} className={`rule grid gap-2 py-4 md:grid-cols-12 ${label === "Total" ? "font-semibold" : ""}`}>
                <dt className="font-display text-[16px] md:col-span-3">{label}</dt>
                <dd className="mono text-[14px] md:col-span-3">{amount}</dd>
                <dd className="text-[13px] text-ink-2 md:col-span-6">{note}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-[14px] text-ink-2">
            How redemption works: the bridge reserve sits in the native vault&apos;s protocol inventory from block zero.
            Depositing ERC-20 MRV into the Robinhood Chain adapter releases the same amount of native MRV from that
            reserve after Robinhood Chain&apos;s finalized tag; locking native MRV releases ERC-20 MRV from the Robinhood
            liquidity vault after six Minerva blocks. Neither direction mints. The supply statement carries the
            reconciliation line by line.
          </p>
          <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-2">
            <li>
              <Link href="/docs/supply-statement/" className="link arrow text-[15px]">
                Supply statement
              </Link>
            </li>
            <li>
              <Link href="/bridge/" className="link arrow text-[15px]">
                Bridge status and risk
              </Link>
            </li>
          </ul>
        </div>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">What is live</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            The same statuses the security page uses. Nothing here is marked beyond what has been run and recorded.
          </p>
        </div>
        <dl className="lg:col-span-8">
          {STATUS.map(([surface, status, note]) => (
            <div key={surface} className="rule grid gap-3 py-5 md:grid-cols-12">
              <dt className="font-display text-[17px] md:col-span-4">{surface}</dt>
              <dd className="md:col-span-3">
                <StatusChip status={status} />
              </dd>
              <dd className="text-[13px] text-ink-2 md:col-span-5">{note}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Chart</h2>
        </div>
        <div className="lg:col-span-8">
          <div className="overflow-hidden rounded-sm border border-line bg-navy">
            <iframe
              src={TOKEN.chartEmbed}
              title={`${TOKEN.symbol} price chart on Dexscreener`}
              className="block h-[420px] w-full sm:h-[520px]"
              loading="lazy"
              allow="clipboard-write"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
          <p className="mono mt-3 text-[12px] text-ink-2">
            Embedded from Dexscreener. Prices come from on-chain trades on {TOKEN.chain}; Minerva does not operate the
            market and makes no statement about price.
          </p>
        </div>
      </section>

      <section className="wrap rule py-14">
        <h2 className="eyebrow">Hold it, use it</h2>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            { href: TOKEN.explorer, label: "Add to a wallet from the explorer", note: "Robinhood Chain, chain id 4663", external: true },
            { href: WALLET.chromeWebStore, label: "Minerva Wallet", note: "post-quantum accounts for the Minerva chain", external: true },
            { href: `${TESTNET.site}/`, label: "Try native MRV on the testnet", note: "faucet, RPC and files", external: true },
          ].map((item) => (
            <li key={item.href} className="panel p-5">
              <a href={item.href} className="link arrow text-[15px]" rel="noreferrer noopener">
                {item.label}
              </a>
              <p className="mono mt-2 text-[12px] text-ink-2">{item.note}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
