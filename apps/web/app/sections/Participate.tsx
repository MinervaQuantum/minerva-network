import Link from "next/link";
import { Art, BrandIcon, type BackgroundName } from "@/components/brand/Art";
import { MAINNET, WALLET } from "@/lib/site";

const PATHS: { title: string; art: BackgroundName; icon: number; body: string; links: { href: string; label: string; external?: boolean }[] }[] = [
  {
    title: "Run a node",
    art: "quantum-runtime",
    icon: 5,
    body: "Build minerva-geth or the Docker image, initialise from the published genesis, connect to the bootnodes, verify the genesis hash with minerva doctor.",
    links: [
      { href: "/network/#run", label: "Node setup" },
      { href: "/docs/mainnet-config/", label: "Genesis, bootnodes, endpoints" },
      { href: "/docs/release-process/", label: "Release verification" },
    ],
  },
  {
    title: "Mine",
    art: "open-mining",
    icon: 11,
    body: "Ethash Proof of Work. Set a Minerva account as the reward address and start with --mine; rewards and the miner share of base fees are credited to that account.",
    links: [
      { href: "/network/#mine", label: "Mining setup" },
      { href: "/docs/supply-statement/", label: "Issuance and fee split" },
      { href: MAINNET.genesisFile, label: "genesis.json", external: true },
    ],
  },
  {
    title: "Build",
    art: "minerva-sdk",
    icon: 7,
    body: "Deploy Solidity contracts with standard tooling. Use @minervaquantum/sdk to create accounts, read account control state and send native transactions.",
    links: [
      { href: "/build/", label: "Developer documentation" },
      { href: "/docs/sdk/", label: "@minervaquantum/sdk" },
      { href: WALLET.downloads, label: `Minerva Wallet ${WALLET.version}`, external: true },
    ],
  },
];

export function Participate() {
  return (
    <section id="participate" aria-labelledby="participate-heading" className="rule">
      <div className="wrap section">
        <p className="eyebrow">Participate</p>
        <h2 id="participate-heading" className="mt-4 text-[clamp(28px,3.4vw,44px)]">
          Run, mine, build
        </h2>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {PATHS.map((path) => (
            <article key={path.title} className="overflow-hidden rounded-sm border border-line bg-surface">
              <div className="relative aspect-video overflow-hidden border-b border-line">
                <Art name={path.art} sizes="(min-width: 768px) 33vw, 100vw" className="absolute inset-0" />
                <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(6,7,26,0) 40%, rgba(16,18,41,0.9) 100%)" }} aria-hidden="true" />
                <BrandIcon n={path.icon} size={52} className="absolute bottom-4 left-5" />
              </div>
              <div className="p-6">
                <h3 className="font-display text-[20px]">{path.title}</h3>
                <p className="mt-3 text-[14px] text-ink-2">{path.body}</p>
                <ul className="mt-5 flex flex-col gap-2">
                  {path.links.map((link) =>
                    link.external ? (
                      <li key={link.href}>
                        <a href={link.href} className="link arrow text-[14px]" rel="noreferrer noopener">
                          {link.label}
                        </a>
                      </li>
                    ) : (
                      <li key={link.href}>
                        <Link href={link.href} className="link arrow text-[14px]">
                          {link.label}
                        </Link>
                      </li>
                    ),
                  )}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
