import Link from "next/link";
import { BrandIcon } from "@/components/brand/Art";
import { CopyAddress } from "@/components/ui/CopyAddress";
import { TOKEN } from "@/lib/site";

export function TokenSection() {
  return (
    <section id="token" aria-labelledby="token-heading" className="rule">
      <div className="wrap section">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-4">
              <BrandIcon n={9} size={48} />
              <p className="eyebrow">
                {TOKEN.symbol} on {TOKEN.chain}
              </p>
            </div>
            <h2 id="token-heading" className="mt-4 max-w-[20ch] text-[clamp(28px,3.4vw,44px)]">
              Contract address
            </h2>
            <p className="mt-5 max-w-[60ch] text-[15px] text-ink-2">
              The MRV token on {TOKEN.chain} (chain id {TOKEN.chainId}). Check the address against the
              explorer before interacting with any contract that claims to be MRV. Only this address is
              Minerva&apos;s.
            </p>
          </div>
          <div className="lg:col-span-7">
            <CopyAddress value={TOKEN.address} label={`${TOKEN.symbol} contract · ${TOKEN.chain}`} />
            <ul className="mt-5 flex flex-wrap gap-x-8 gap-y-2">
              <li>
                <a href={TOKEN.chart} className="link arrow text-[15px]" rel="noreferrer noopener">
                  Chart on Binance Web3
                </a>
              </li>
              <li>
                <a href={TOKEN.explorer} className="link arrow text-[15px]" rel="noreferrer noopener">
                  Token on the {TOKEN.chain} explorer
                </a>
              </li>
              <li>
                <Link href="/token/" className="link arrow text-[15px]">
                  Supply, backing, status
                </Link>
              </li>
            </ul>
            <p className="mono mt-4 text-[13px] text-ink-2">
              Prices come from on-chain trades on {TOKEN.chain}; Minerva does not operate the market.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
