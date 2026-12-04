import Link from "next/link";
import { NetworkStats } from "@/components/network/NetworkStats";
import { MAINNET, TESTNET } from "@/lib/site";

export function LiveNetwork() {
  return (
    <section id="live" aria-labelledby="live-heading" className="rule">
      <div className="wrap section">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow">Network</p>
            <h2 id="live-heading" className="mt-4 text-[clamp(28px,3.4vw,44px)]">
              Mainnet {MAINNET.chainId} is live
            </h2>
            <p className="mt-5 max-w-[46ch] text-[15px] text-ink-2">
              Launched {MAINNET.launchedOn}: public RPC, two explorers, the bridge from Robinhood Chain
              and a published genesis. Anyone can sync a node, mine a block and send a native transaction
              today. The testnet (chain {TESTNET.chainId}) stays up for development.
            </p>
            <ul className="mt-6 flex flex-col gap-2">
              <li>
                <Link href="/network/#run" className="link arrow text-[15px]">
                  Run a node
                </Link>
              </li>
              <li>
                <Link href="/core-v1/" className="link arrow text-[15px]">
                  Core v1: what is verified and how
                </Link>
              </li>
              <li>
                <a href={MAINNET.explorer} className="link arrow text-[15px]" rel="noreferrer noopener">
                  Open the explorer
                </a>
              </li>
              <li>
                <Link href="/roadmap/" className="link arrow text-[15px]">
                  Roadmap: what is in hand and what follows
                </Link>
              </li>
            </ul>
          </div>
          <div className="lg:col-span-8">
            <NetworkStats />
          </div>
        </div>
      </div>
    </section>
  );
}
