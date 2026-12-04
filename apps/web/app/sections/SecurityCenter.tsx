import Link from "next/link";
import { WALLET } from "@/lib/site";
import { ArtPanel } from "@/components/brand/Art";

const SAMPLE = {
  address: "0x7D3488118952dD7A7d087Ff7845151fd3C1A5829",
  network: "Minerva Testnet · chain 77138",
  commitment: "0xdff7…90b9",
  policyVersion: 1,
  lastUpdate: "0x9c4e…a1d7 · block 12,418",
};

export function SecurityCenter({ standalone = false }: { standalone?: boolean }) {
  return (
    <section id="security-center" aria-labelledby="sc-heading" className="rule">
      <div className="wrap section">
        {!standalone ? (
          <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <p className="eyebrow">Wallet</p>
              <h2 id="sc-heading" className="mt-4 max-w-[24ch] text-[clamp(28px,3.4vw,44px)]">
                Account control in Minerva Wallet
              </h2>
              <p className="mt-5 max-w-[60ch] text-[15px] text-ink-2">
                The wallet reads the account's current control record from the chain and shows it
                next to the account's state. Requested and confirmed changes are listed separately.
                The fields below follow the implemented account model.
              </p>
            </div>
            <div className="lg:col-span-5">
              <ArtPanel name="recovery-kit" caption="Recovery Kit" aspect="aspect-[16/10]" />
            </div>
          </div>
        ) : (
          <h2 id="sc-heading" className="eyebrow">
            Account control in Minerva Wallet
          </h2>
        )}

        <div className="panel mt-10 overflow-hidden" aria-label="Minerva Wallet account control, sample data">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
            <span className="eyebrow">Account</span>
            <span className="mono text-[11px] uppercase tracking-[0.16em] text-warn">Sample data · not connected</span>
          </div>
          <div className="grid lg:grid-cols-2">
            <div className="border-b border-line p-6 lg:border-b-0 lg:border-r md:p-8">
              <p className="eyebrow">Identity</p>
              <dl className="mt-4">
                <Row label="Address" value={SAMPLE.address} />
                <Row label="Network" value={SAMPLE.network} />
                <Row label="Control Key" value={`on-chain record · policy v${SAMPLE.policyVersion}`} />
                <Row label="Key commitment" value={SAMPLE.commitment} />
                <Row label="Authorization policy" value="native-only · 0 device keys" />
                <Row label="Recovery configuration" value="Recovery Kit (encrypted key backup)" />
                <Row label="Last confirmed update" value={SAMPLE.lastUpdate} />
              </dl>
              <div className="mt-6 flex gap-3">
                <span className="btn btn-solid">Receive</span>
                <span className="btn btn-outline">Send</span>
              </div>
            </div>

            <div className="p-6 md:p-8">
              <p className="eyebrow">Control actions</p>
              <ul className="mt-4 flex flex-col">
                <li className="rule py-4">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-display text-[16px]">Control Key rotation</span>
                    <span className="mono text-[11px] uppercase tracking-[0.16em] text-ink-2">Confirmed · v1</span>
                  </div>
                  <p className="mt-2 text-[13px] text-ink-2">
                    Shows the key that is authoritative now, read from the Account Control Registry, not
                    the key the account was created with.
                  </p>
                </li>
                <li className="rule py-4">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-display text-[16px]">Pending rotation</span>
                    <span className="mono text-[11px] uppercase tracking-[0.16em] text-warn">Requested · not effective</span>
                  </div>
                  <p className="mt-2 text-[13px] text-ink-2">
                    A requested rotation is listed separately until its block confirms. The previous key
                    stays valid until then.
                  </p>
                </li>
                <li className="rule py-4">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-display text-[16px]">Recovery policy</span>
                    <span className="mono text-[11px] uppercase tracking-[0.16em] text-ink-2">Recovery Kit</span>
                  </div>
                  <p className="mt-2 text-[13px] text-ink-2">
                    An encrypted backup of the ML-DSA key with a rehearsal flow. Guardian-based recovery
                    is specified, not shipped.
                  </p>
                </li>
                <li className="rule py-4">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-display text-[16px]">Device keys</span>
                    <span className="mono text-[11px] uppercase tracking-[0.16em] text-ink-2">0 enrolled</span>
                  </div>
                  <p className="mt-2 text-[13px] text-ink-2">
                    Scoped keys limited to zero-value self-calls; revocation takes effect at consensus.
                  </p>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <p className="mono mt-5 max-w-[80ch] text-[13px] text-ink-2">
          This page never asks for a key or a Recovery Kit. Signing and recovery happen in{" "}
          <a href={WALLET.downloads} className="link" rel="noreferrer noopener">
            Minerva Wallet {WALLET.version}
          </a>
          ; the account model is described under{" "}
          <Link href="/accounts/" className="link">
            Accounts
          </Link>
          .
        </p>
      </div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="kv">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
