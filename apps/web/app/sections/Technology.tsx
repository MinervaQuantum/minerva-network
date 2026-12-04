import Link from "next/link";
import { BrandIcon } from "@/components/brand/Art";

const AREAS = [
  {
    icon: 11,
    title: "Mining",
    href: "/network/#mine",
    summary: "Ethash Proof of Work. 1 MRV per block, halving every 10,500,000 blocks; 70 % of every base fee is burned.",
  },
  {
    icon: 5,
    title: "Post-quantum cryptography",
    href: "/security/",
    summary: "Every account signs with ML-DSA-65 (NIST FIPS 204), verified by a native precompile on every node.",
  },
  {
    icon: 7,
    title: "Smart contracts",
    href: "/build/",
    summary: "Standard EVM at Shanghai rules. Solidity, Foundry and viem work unchanged; ERC-1271 verifies account signatures.",
  },
  {
    icon: 10,
    title: "Account security",
    href: "/accounts/",
    summary: "The address never changes. The Control Key rotates on-chain and consensus rejects the old key from that block on.",
  },
  {
    icon: 1,
    title: "Network infrastructure",
    href: "/network/",
    summary: "minerva-geth node, mainnet 77139 and testnet 77138, TypeScript SDK, Minerva Wallet and a guardian-attested bridge to Robinhood Chain.",
  },
];

export function Technology() {
  return (
    <section id="technology" aria-labelledby="technology-heading" className="rule">
      <div className="wrap section">
        <p className="eyebrow">Technology</p>
        <h2 id="technology-heading" className="mt-4 max-w-[24ch] text-[clamp(28px,3.4vw,44px)]">
          What the network consists of
        </h2>
        <div className="mt-12 grid gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
          {AREAS.map((area) => (
            <article key={area.title} className="flex flex-col bg-navy p-6">
              <BrandIcon n={area.icon} size={44} />
              <h3 className="mt-5 font-display text-[19px]">{area.title}</h3>
              <p className="mt-3 flex-1 text-[15px] leading-relaxed text-ink-2">{area.summary}</p>
              <Link href={area.href} className="link arrow mt-6 self-start text-[14px]">
                Details
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
