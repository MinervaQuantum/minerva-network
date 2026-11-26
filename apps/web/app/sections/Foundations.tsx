import Link from "next/link";
import { TESTNET, WALLET } from "@/lib/site";

const GROUPS = [
  {
    title: "Documentation",
    links: [
      { href: "/docs/", label: "All documents" },
      { href: "/docs/pq-native-transaction-layer/", label: "Transaction layer specification" },
      { href: "/docs/threat-model/", label: "Threat model" },
      { href: "/docs/coverage-matrix/", label: "Coverage matrix" },
    ],
  },
  {
    title: "Releases",
    links: [
      { href: WALLET.downloads, label: `Minerva Wallet ${WALLET.version}`, external: true },
      { href: "/docs/release-process/", label: "Build reproducibility and signing" },
      { href: "/media/", label: "Brand assets and media" },
    ],
  },
  {
    title: "Security",
    links: [
      { href: "/security/", label: "Security model" },
      { href: "/core-v1/", label: "Core v1 verification status" },
      { href: "/bridge/", label: "Bridge status" },
    ],
  },
  {
    title: "Network files",
    links: [
      { href: `${TESTNET.site}/`, label: "Testnet facts", external: true },
      { href: TESTNET.genesisFile, label: "genesis.json", external: true },
      { href: TESTNET.bootnodesFile, label: "bootnodes.json", external: true },
    ],
  },
];

export function Foundations() {
  return (
    <section id="foundations" aria-labelledby="foundations-heading" className="rule">
      <div className="wrap section">
        <figure className="overflow-hidden rounded-sm border border-line">
          <img
            src="/brand/banners/roman-foundations-1500.webp"
            alt="Decentralization that endures. A stone wall rendered in navy wireframe."
            width={1500}
            height={500}
            loading="lazy"
            decoding="async"
            className="h-auto w-full"
          />
        </figure>
        <div className="mt-12 grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow">Reference</p>
            <h2 id="foundations-heading" className="mt-4 text-[clamp(28px,3.4vw,44px)]">
              Documentation and network files
            </h2>
            <p className="mt-5 max-w-[46ch] text-[14px] text-ink-2">
              The documents are rendered from the repository at build time. Releases carry signed
              checksums and a published verification key. The source repository is not public yet.
            </p>
          </div>
          <div className="grid gap-10 sm:grid-cols-2 lg:col-span-8 lg:grid-cols-4">
            {GROUPS.map((group) => (
              <div key={group.title}>
                <h3 className="eyebrow">{group.title}</h3>
                <ul className="mt-5 flex flex-col gap-3">
                  {group.links.map((link) =>
                    link.external ? (
                      <li key={link.href}>
                        <a href={link.href} className="link text-[14px]" rel="noreferrer noopener">
                          {link.label}
                        </a>
                      </li>
                    ) : (
                      <li key={link.href}>
                        <Link href={link.href} className="link text-[14px]">
                          {link.label}
                        </Link>
                      </li>
                    ),
                  )}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
