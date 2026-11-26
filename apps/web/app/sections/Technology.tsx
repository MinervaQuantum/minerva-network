import Link from "next/link";
import { BrandIcon } from "@/components/brand/Art";

const AREAS = [
  {
    icon: 11,
    title: "Mining",
    href: "/network/#mine",
    points: [
      "Proof of Work with the Ethash algorithm; the chain is secured by hash rate, not stake.",
      "Block reward 1 MRV, halving every 10,500,000 blocks; 21,000,000 MRV scheduled issuance, no tail emission.",
      "Base fee split: 30 % to the miner, 70 % burned. No uncle rewards, no difficulty bomb.",
      "Rewards are paid to a Minerva account. Any CPU or GPU miner can start from the published genesis and bootnode.",
    ],
  },
  {
    icon: 5,
    title: "Post-quantum cryptography",
    href: "/security/",
    points: [
      "ML-DSA-65 (NIST FIPS 204) is the account signature scheme. Public key 1952 bytes, signature 3309 bytes.",
      "Verification runs in a native precompile at 0x…4D00, implemented with Cloudflare CIRCL; wallets sign with an independent implementation.",
      "Signatures bind chain id, account, nonce, policy version and the full transaction under a constant context.",
      "SLH-DSA (FIPS 205) is tracked as the hash-based fallback; it is research, not consensus code.",
    ],
  },
  {
    icon: 7,
    title: "Smart contracts",
    href: "/build/",
    points: [
      "Standard EVM at Shanghai rules with 0x addresses; Solidity, Foundry and viem work unchanged for contract code.",
      "Every caller is a contract account, so ecrecover-based signer checks do not apply; ERC-1271 verifies account signatures.",
      "System contracts at fixed addresses: security modes, readiness, account factory, account control registry, migration reserve.",
      "The authorizing key of the current transaction is readable in-contract through the MINERVA_TX_CONTEXT precompile.",
    ],
  },
  {
    icon: 10,
    title: "Account security",
    href: "/accounts/",
    points: [
      "The address is derived once (CREATE2 from the initial key and a salt) and never changes.",
      "The Control Key rotates by writing a new key commitment and policy version to the Account Control Registry; the old key is rejected by consensus from that block.",
      "Device keys carry scopes (targets, value window, expiry) and are limited to zero-value self-calls at the protocol level.",
      "Recovery today is an encrypted Recovery Kit; policy-based recovery is specified and not yet built.",
    ],
  },
  {
    icon: 1,
    title: "Network infrastructure",
    href: "/network/",
    points: [
      "minerva-geth, a CoreGeth fork, with standard JSON-RPC plus the minerva_ namespace (sendRawPQTransaction, getAccountControl, getDeviceKey, networkInfo).",
      "Public testnet 77138: RPC, faucet and PQ relayer behind one host; genesis and bootnode published.",
      "TypeScript SDK, Minerva Wallet (mobile, extension, desktop), reproducible node builds with SSH and ML-DSA-65 signed checksums.",
      "A liquidity-backed Ethereum bridge is built and tested; it is a separate security gate and is not live.",
    ],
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
        <div className="mt-12 grid gap-px overflow-hidden rounded-sm border border-line bg-line md:grid-cols-2 lg:grid-cols-5">
          {AREAS.map((area) => (
            <article key={area.title} className="flex flex-col bg-navy p-6">
              <BrandIcon n={area.icon} size={44} />
              <h3 className="mt-5 font-display text-[19px]">{area.title}</h3>
              <ul className="mt-4 flex flex-1 flex-col gap-3">
                {area.points.map((p) => (
                  <li key={p} className="border-l border-line pl-3 text-[13.5px] leading-relaxed text-ink-2">
                    {p}
                  </li>
                ))}
              </ul>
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
