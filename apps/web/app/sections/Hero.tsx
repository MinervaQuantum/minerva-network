import Link from "next/link";
import { HeroEmblem } from "@/components/brand/HeroEmblem";
import { NetworkStats } from "@/components/network/NetworkStats";
import { PROTOCOL, TESTNET, WALLET } from "@/lib/site";

const FACTS = [
  ["Consensus", "Proof of Work (Ethash)"],
  ["Signatures", "ML-DSA-65, FIPS 204"],
  ["Execution", "EVM, Shanghai rules"],
  ["Testnet", `chain ${TESTNET.chainId}, live`],
] as const;

export function Hero() {
  return (
    <section id="hero" className="relative overflow-hidden">
      <div className="wrap grid min-h-[100svh] items-center gap-12 pt-28 pb-16 lg:grid-cols-12 lg:gap-8 lg:pt-32">
        <div className="order-2 lg:order-1 lg:col-span-7">
          <p className="eyebrow reveal reveal-1">Minerva · Layer 1</p>
          <h1 className="mt-6 font-display font-medium leading-[1.04] tracking-[-0.02em] text-[clamp(36px,4.6vw,72px)]">
            <span className="reveal reveal-2 block">Proof-of-Work.</span>
            <span className="reveal reveal-3 block">Post-Quantum Security.</span>
            <span className="reveal reveal-3 block text-ink-2">Built for the next generation of blockchain.</span>
          </h1>
          <p className="reveal reveal-4 mt-8 max-w-[62ch] text-[17px] leading-relaxed text-ink-2">
            EVM smart contracts on a mineable chain. Every transaction carries an ML-DSA-65
            signature, verified by every node at pool admission and again at block validation.
            No ECDSA accounts, and no exceptions for miners, faucets or relayers.
          </p>
          <div className="reveal reveal-5 mt-10 flex flex-wrap gap-3">
            <Link href="/network/" className="btn btn-solid arrow">
              Run a node
            </Link>
            <Link href="/docs/" className="btn btn-outline arrow">
              Documentation
            </Link>
            <a href={WALLET.downloads} className="btn btn-outline arrow" rel="noreferrer noopener">
              Wallet {WALLET.version}
            </a>
          </div>
          <dl className="reveal reveal-5 mt-12 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            {FACTS.map(([k, v]) => (
              <div key={k}>
                <dt className="eyebrow">{k}</dt>
                <dd className="mt-1 font-display text-[15px]">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="order-1 lg:order-2 lg:col-span-5">
          <HeroEmblem />
        </div>
      </div>

      <div className="rule">
        <div className="wrap flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1 md:flex-row md:items-center md:gap-6">
            <span className="eyebrow">Current milestone</span>
            <Link href="/core-v1/" className="font-display text-[15px] arrow">
              Core v1: post-quantum account hardening, verification status
            </Link>
          </div>
          <div className="flex flex-col gap-1 md:items-end">
            <span className="mono text-[12px] text-ink-2">
              Transaction type {PROTOCOL.txType} · precompile {PROTOCOL.precompiles[0].address.slice(0, 6)}…4D00
            </span>
            <NetworkStats compact />
          </div>
        </div>
      </div>
    </section>
  );
}
