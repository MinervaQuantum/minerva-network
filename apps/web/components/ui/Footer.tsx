import Link from "next/link";
import { BUILD, MAINNET, TESTNET, WALLET, shortHex } from "@/lib/site";

const COLUMNS: { title: string; links: { href: string; label: string; external?: boolean }[] }[] = [
  {
    title: "Documentation",
    links: [
      { href: "/docs/", label: "All documents" },
      { href: "/docs/architecture/", label: "Architecture overview" },
      { href: "/docs/pq-native-transaction-layer/", label: "PQ-native transaction layer" },
      { href: "/docs/sdk/", label: "SDK" },
    ],
  },
  {
    title: "Source and releases",
    links: [
      { href: WALLET.downloads, label: `Minerva Wallet ${WALLET.version}`, external: true },
      { href: "/docs/release-process/", label: "Release process and signing" },
      { href: `${MAINNET.site}/`, label: "Mainnet facts and files", external: true },
      { href: `${TESTNET.site}/`, label: "Testnet facts and files", external: true },
      { href: "/media/", label: "Media and brand assets" },
    ],
  },
  {
    title: "Security",
    links: [
      { href: "/security/", label: "Security overview" },
      { href: "/core-v1/", label: "Core v1 evidence" },
      { href: "/docs/threat-model/", label: "Threat model" },
      { href: "/bridge/", label: "Bridge status and risk" },
      { href: "/token/", label: "MRV token contract" },
    ],
  },
  {
    title: "Network",
    links: [
      { href: "/network/", label: "Run, mine, participate" },
      { href: "/roadmap/", label: "Roadmap" },
      { href: "/verify/", label: "Check it yourself" },
      { href: MAINNET.genesisFile, label: "genesis.json", external: true },
      { href: MAINNET.bootnodesFile, label: "bootnodes.json", external: true },
      { href: "/privacy/", label: "Privacy" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="rule">
      <div className="wrap section">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h2 className="eyebrow mb-5">{column.title}</h2>
              <ul className="flex flex-col gap-3">
                {column.links.map((link) =>
                  link.external ? (
                    <li key={link.href}>
                      <a href={link.href} className="link text-[15px]" rel="noreferrer noopener">
                        {link.label}
                      </a>
                    </li>
                  ) : (
                    <li key={link.href}>
                      <Link href={link.href} className="link text-[15px]">
                        {link.label}
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
        </div>

        <div className="rule mt-16 flex flex-col gap-8 pt-8 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-5">
            <img
              src="/brand/lockup/vertical.png"
              alt="Minerva. Post-quantum, proof of work."
              width={1000}
              height={925}
              className="h-24 w-auto"
              loading="lazy"
              decoding="async"
            />
            <p className="max-w-[52ch] text-sm text-ink-2">
              A mineable Layer 1 under development. Everything on this site describes an engineering
              milestone, not a completed certification, and nothing here is an offer or advice.
            </p>
          </div>
          <dl className="mono grid gap-1 text-[13px] text-ink-2">
            <div className="flex gap-3">
              <dt className="uppercase tracking-[0.16em]">Mainnet</dt>
              <dd>
                chain {MAINNET.chainId} · genesis {shortHex(MAINNET.genesisHash, 8, 6)}
              </dd>
            </div>
            <div className="flex gap-3">
              <dt className="uppercase tracking-[0.16em]">Testnet</dt>
              <dd>
                chain {TESTNET.chainId} · genesis {shortHex(TESTNET.genesisHash, 8, 6)}
              </dd>
            </div>
            <div className="flex gap-3">
              <dt className="uppercase tracking-[0.16em]">Build</dt>
              <dd>
                {BUILD.node}, commit {BUILD.commit} ({BUILD.date})
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </footer>
  );
}
