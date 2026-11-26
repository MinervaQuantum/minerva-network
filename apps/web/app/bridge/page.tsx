import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { FlyerStrip } from "@/components/brand/FlyerStrip";

export const metadata: Metadata = {
  title: "Bridge status and risk",
  description:
    "The Minerva bridge is a liquidity-backed bridge between Ethereum MRV and native MRV. Its real-value launch is a separate security gate from Core v1.",
};

export default function BridgePage() {
  return (
    <>
      <PageHeader
        eyebrow="Bridge · separate security gate"
        title="Bridge status"
        lede="A liquidity-backed bridge between Ethereum MRV and native MRV, with explicit ledgers, guardian-attested cancellation and settlement, and no wrapped token. Its contracts are built and tested; it is not running on the Minerva testnet."
        art="ethereum-bridge"
        artCaption="Ethereum bridge"
      />

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Status</h2>
        </div>
        <dl className="lg:col-span-8">
          {[
            ["Contracts and relayer", "LOCALLY TESTED", "42 Foundry tests including ledger invariant fuzzing; relayer, indexer and monitor test suites pass"],
            ["Minerva testnet deployment", "PLANNED", "The relaunched testnet genesis carries no bridge contracts; installation is a planned step"],
            ["Ethereum side", "PLANNED", "A Sepolia deployment under Minerva names has not been made; the previous deployment is not used"],
            ["Guardian keys", "IMPLEMENTED", "Guardian attestations are classical (EIP-191) signatures; this is a known gap against the exact claim"],
            ["Real-value launch", "PLANNED", "A separate gate: audit, PQ-controlled guardians, live testnet proof, loss-allocation policy"],
          ].map(([surface, status, note]) => (
            <div key={surface} className="rule grid gap-3 py-5 md:grid-cols-12">
              <dt className="font-display text-[17px] md:col-span-4">{surface}</dt>
              <dd className="md:col-span-3">
                <StatusChip status={status as "PLANNED" | "IMPLEMENTED" | "LOCALLY TESTED"} />
              </dd>
              <dd className="text-[13px] text-ink-2 md:col-span-5">{note}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Risk</h2>
        </div>
        <ul className="lg:col-span-8 grid gap-4 md:grid-cols-2">
          {[
            ["Liquidity model", "V1 is a pure liquidity pool. LP principal can become unavailable while bridge demand consumes Ethereum-side liquidity; fees, caps and epoch rewards constrain, not remove, that risk."],
            ["Guardians", "Releases need a guardian threshold on both chains; a relayer alone moves nothing. The guardian keys are classical today, so bridged funds are outside the post-quantum claim."],
            ["Cancellation", "Refunds follow evidence, never a timer: a destination must have recorded the message as expired before guardians sign a cancellation. Double payout is impossible by construction."],
            ["Nothing live", "No bridge contract holds value on the Minerva testnet or on Ethereum under Minerva's name. Treat any site claiming otherwise as unrelated."],
          ].map(([title, body]) => (
            <li key={title} className="panel p-5">
              <h3 className="font-display text-[16px]">{title}</h3>
              <p className="mt-2 text-[13px] text-ink-2">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <FlyerStrip
        items={[
          { slug: "reserve-transfers", alt: "Transfers, without bridge minting.", href: "/docs/bridge-architecture/" },
          { slug: "epoch-liquidity", alt: "Liquidity, organized in epochs.", href: "/docs/bridge-lp-guide/" },
          { slug: "liquidity-vault", alt: "Liquidity vault", href: "/docs/bridge-security-assumptions/" },
        ]}
      />

      <section className="wrap rule py-14">
        <h2 className="eyebrow">Documentation</h2>
        <ul className="mt-6 grid gap-4 md:grid-cols-4">
          {[
            { href: "/docs/bridge-architecture/", label: "Architecture" },
            { href: "/docs/bridge-security-assumptions/", label: "Security assumptions" },
            { href: "/docs/bridge-spec/", label: "Accounting and rewards specification" },
            { href: "/docs/bridge-lp-guide/", label: "Liquidity provider guide" },
          ].map((item) => (
            <li key={item.href} className="panel p-5">
              <Link href={item.href} className="font-display text-[17px] arrow">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
