import Link from "next/link";
import { HeroEmblem } from "@/components/brand/HeroEmblem";
import { CopyAddress } from "@/components/ui/CopyAddress";
import { MAINNET, TOKEN, WALLET } from "@/lib/site";

const FACTS = [
  ["Consensus", "Proof of Work (Ethash)"],
  ["Signatures", "ML-DSA-65, FIPS 204"],
  ["Execution", "EVM, Shanghai rules"],
  ["Mainnet", `chain ${MAINNET.chainId}, live`],
] as const;

export function Hero() {
  return (
    <section id="hero" className="relative overflow-hidden">
      <div className="wrap grid items-center gap-10 pt-24 pb-16 lg:min-h-[100svh] lg:grid-cols-12 lg:gap-8 lg:pt-32">
        <div className="lg:col-span-7">
          <p className="eyebrow reveal reveal-1">Minerva · Layer 1</p>
          <h1 className="reveal reveal-2 mt-6 max-w-[14ch] font-display font-medium leading-[1.04] tracking-[-0.02em] text-[clamp(38px,5vw,76px)]">
            Proof of work. Post-quantum accounts.
          </h1>
          <p className="reveal reveal-3 mt-7 max-w-[56ch] text-[clamp(17px,1.4vw,20px)] leading-relaxed text-ink-2">
            A mineable EVM chain where every account signs with ML-DSA-65 and every node checks that
            signature before a block is accepted. No ECDSA accounts, no exceptions.
          </p>
          <div className="reveal reveal-4 mt-10 flex flex-wrap gap-3">
            <a href={WALLET.downloads} className="btn btn-solid arrow" rel="noreferrer noopener">
              Get the wallet
            </a>
            <Link href="/token/" className="btn btn-outline arrow">
              MRV token
            </Link>
            <Link href="/network/#run" className="btn btn-outline arrow">
              Run a node
            </Link>
          </div>
          <div className="reveal reveal-5 mt-8 max-w-[600px]">
            <CopyAddress value={TOKEN.address} label={`${TOKEN.symbol} contract · ${TOKEN.chain}`} />
          </div>
          <dl className="reveal reveal-5 mt-10 grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-4">
            {FACTS.map(([k, v]) => (
              <div key={k}>
                <dt className="eyebrow">{k}</dt>
                <dd className="mt-1 font-display text-[15px]">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mx-auto w-full max-w-[280px] sm:max-w-[360px] lg:col-span-5 lg:max-w-none">
          <HeroEmblem />
        </div>
      </div>
    </section>
  );
}
