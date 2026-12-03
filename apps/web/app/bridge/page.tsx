import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { FlyerStrip } from "@/components/brand/FlyerStrip";
import { TOKEN } from "@/lib/site";

const MINERVA_TESTNET = {
  chain: "Minerva testnet (chain 77138)",
  deployedOn: "4 December 2026",
  contracts: [
    ["Native bridge vault", "0x3Fb3777e302e2d9bfea2C70F7BC70fC43ee8682b"],
    ["Message registry", "0xB5dC041b085407a1c477a351cB6550FB7cA09946"],
    ["Guardian verifier (ML-DSA-65)", "0x926Bb1D7bB85F279BFC2650F3B437Fbc7Fb3b076"],
  ],
} as const;

const ROBINHOOD_TESTNET = {
  chain: "Robinhood Chain Testnet (chain 46630)",
  deployedOn: "3 December 2026",
  contracts: [
    ["Test MRV token", "0xCb5FBF52477dB34cF4744421717d7ea42B3f78eB"],
    ["Deposit adapter", "0xA0062579a7Ad9029714821570b317399BcC4beC9"],
    ["Liquidity vault", "0xd61cefD46eA650325Cf998387E8d7e9019d66106"],
    ["Message registry", "0xC318F1C206985393B8C348A67669d5c31c105ea0"],
    ["Guardian manager", "0x17B1DE604709d4757fe4Bc66b01cC5293A6A731f"],
    ["Fee collector", "0x8D9De3432171902884d398b3974324CC1ce8132A"],
    ["Reward distributor", "0xA69b9c5c46431C746a0761c8D1F48452c39D999a"],
  ],
} as const;

export const metadata: Metadata = {
  title: "Bridge status and risk",
  description:
    "The Minerva bridge moves MRV between Robinhood Chain and the Minerva chain without minting. It runs on both testnets with test tokens; the real-value launch is a separate security gate.",
};

export default function BridgePage() {
  return (
    <>
      <PageHeader
        eyebrow="Bridge · separate security gate"
        title="Bridge status"
        lede="A liquidity-backed bridge between the MRV ERC-20 on Robinhood Chain and native MRV on the Minerva chain, with explicit ledgers, guardian-attested settlement and cancellation, and no wrapped token. It is deployed on both testnets and moving test tokens; nothing of value crosses it yet."
        art="ethereum-bridge"
        artCaption="Bridge"
      />

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Status</h2>
        </div>
        <dl className="lg:col-span-8">
          {[
            ["Contracts and relayer", "LOCALLY TESTED", "42 Foundry tests including ledger invariant fuzzing; relayer, indexer and monitor test suites pass"],
            ["Minerva testnet deployment", "IMPLEMENTED", "Vault, message registry and guardian verifier deployed on chain 77138 on 3 December 2026 through a post-quantum account; 1,000 test MRV of inventory"],
            ["Robinhood Chain Testnet deployment", "IMPLEMENTED", "Deposit adapter, liquidity vault, registry, guardian manager, fee collector and reward distributor on chain 46630 over a test MRV token"],
            ["Guardians", "IMPLEMENTED", "Three guardians, threshold two of three, on both chains. Attestations are classical (EIP-191) signatures; this is a known gap against the exact claim"],
            ["Live round trip", "IMPLEMENTED", "Run on 3 December 2026 between the two testnets: 2 test MRV deposited on Robinhood Chain Testnet, released as native MRV after finality, locked back and released as ERC-20, both escrows settled by the hosted relayer; transaction hashes below"],
            ["Hosted services", "IMPLEMENTED", "Relayer in execute mode, indexer, monitor and the bridge web app run on the testnet host behind testnet.minervachain.org/bridge since 3 December 2026"],
            ["Instant lane", "IMPLEMENTED", "Since 4 December 2026 releases up to 1,000 test MRV go out as soon as the source transaction is in a block, about 15 seconds either way, with a 5,000 MRV cap on fast releases still awaiting full finality; larger transfers wait for the rollup's finalized tag or six Minerva blocks"],
            ["Mainnet MRV", "PLANNED", `The MRV token at ${TOKEN.address.slice(0, 10)}… is not connected to any bridge contract; the mainnet bridge opens with the Minerva mainnet and its genesis bridge reserve`],
            ["Real-value launch", "PLANNED", "A separate gate: audit, PQ-controlled guardians, the recorded live-testnet proof, loss-allocation policy"],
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
            ["Test tokens only", "The contracts below hold testnet MRV with no value. The mainnet MRV token is not bridgeable yet; a site offering to bridge it today is unrelated to Minerva."],
          ].map(([title, body]) => (
            <li key={title} className="panel p-5">
              <h3 className="font-display text-[16px]">{title}</h3>
              <p className="mt-2 text-[13px] text-ink-2">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Testnet deployments</h2>
          <p className="mt-3 text-[13px] text-ink-2">
            Both sides deployed on {MINERVA_TESTNET.deployedOn}. Records with configuration and guardian addresses live in{" "}
            <code>bridge/deployments/</code> of the public repository. Test tokens only.
          </p>
          <a href="https://testnet.minervachain.org/bridge" className="link arrow mt-4 inline-block text-[14px]" rel="noreferrer noopener">
            Use the testnet bridge
          </a>
          <p className="mt-2 text-[12px] text-ink-3">
            Needs test MRV on Robinhood Chain Testnet or test MRV from the Minerva faucet, and Minerva Wallet for the Minerva side. Relayer and indexer status at the same host under <code>/bridge/relayer/</code> and <code>/bridge/indexer/</code>.
          </p>
        </div>
        <div className="lg:col-span-8 grid gap-8">
          {[MINERVA_TESTNET, ROBINHOOD_TESTNET].map((side) => (
            <div key={side.chain}>
              <h3 className="font-display text-[17px]">{side.chain}</h3>
              <dl className="mt-3">
                {side.contracts.map(([name, address]) => (
                  <div key={address} className="rule grid gap-1 py-3 md:grid-cols-12">
                    <dt className="text-[13px] text-ink-2 md:col-span-4">{name}</dt>
                    <dd className="font-mono text-[12px] break-all md:col-span-8">{address}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
          <div>
            <h3 className="font-display text-[17px]">Round trip of 3 December 2026</h3>
            <dl className="mt-3">
              {[
                ["Deposit on Robinhood Chain Testnet", "0x485fab91c291fdaaef3cd65f1de98599b720916f8993cf4ce90b8a0de76573b6"],
                ["Release on Minerva", "0xb31ae79c75274a6c79e04ce344620b8c80c0966ed3be3417710cf3c4cc4e100c"],
                ["Lock on Minerva", "0x23ab7339a99c0b892e4f909f5d514368221a6c5180f3d2c0ad5ace2e65f4e692"],
                ["Release on Robinhood Chain Testnet", "0x8452dca8f549a256b5f5fe8f3d0d27b05055956459efdaaf8fafddf759af10fe"],
              ].map(([name, hash]) => (
                <div key={hash} className="rule grid gap-1 py-3 md:grid-cols-12">
                  <dt className="text-[13px] text-ink-2 md:col-span-4">{name}</dt>
                  <dd className="font-mono text-[12px] break-all md:col-span-8">{hash}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[13px] text-ink-2">
              The Robinhood leg waited about twenty minutes for the rollup&apos;s finalized tag; the Minerva leg waited six blocks. Each release carried two of three guardian signatures. Details in <code>bridge/deployments/minerva-testnet-round-trip.json</code>.
            </p>
          </div>
          <p className="text-[13px] text-ink-2">
            The mainnet MRV token is{" "}
            <Link href="/token/" className="link">
              {TOKEN.address}
            </Link>{" "}
            on Robinhood Chain. It is listed here so nobody mistakes the test token above for it.
          </p>
        </div>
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
