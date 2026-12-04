import Link from "next/link";
import { ArtPanel, BrandIcon } from "@/components/brand/Art";
import { WALLET } from "@/lib/site";

const FILES = [
  { label: "Chrome extension", href: WALLET.chromeWebStore, note: "Chrome Web Store" },
  { label: "Android", href: `${WALLET.downloads}minerva-wallet-${WALLET.version}-android.apk`, note: "signed APK" },
  { label: "Linux", href: `${WALLET.downloads}minerva-wallet-${WALLET.version}-linux-x86_64.AppImage`, note: "AppImage" },
  { label: "Linux (Debian)", href: `${WALLET.downloads}minerva-wallet-${WALLET.version}-linux-x86_64.deb`, note: ".deb package" },
  { label: "Firefox extension", href: `${WALLET.downloads}minerva-wallet-extension-${WALLET.version}-firefox-mv3.zip`, note: "Manifest V3" },
  { label: "Web export", href: `${WALLET.downloads}minerva-wallet-web-${WALLET.version}.tar.gz`, note: "static build" },
];

export function WalletSection() {
  return (
    <section id="wallet" aria-labelledby="wallet-heading" className="rule">
      <div className="wrap section">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <ArtPanel name="minerva-wallet" caption="Minerva Wallet" aspect="aspect-[4/3]" />
          </div>
          <div className="lg:col-span-7">
            <div className="flex items-center gap-4">
              <BrandIcon n={12} size={48} />
              <p className="eyebrow">Minerva Wallet {WALLET.version}</p>
            </div>
            <h2 id="wallet-heading" className="mt-4 max-w-[24ch] text-[clamp(28px,3.4vw,44px)]">
              Mobile, browser extension and desktop
            </h2>
            <p className="mt-5 max-w-[60ch] text-[15px] text-ink-2">
              Creates Minerva accounts, signs MinervaPQTxV1 transactions with ML-DSA-65, rotates Control
              Keys, enrols device keys and produces the Recovery Kit. The extension exposes an EIP-1193
              provider for the Minerva chain. Checksums are signed with SSH and ML-DSA-65; the
              verification key is published next to the files.
            </p>
            <ul className="mt-8 grid gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-2">
              {FILES.map((f) => (
                <li key={f.label} className="bg-navy">
                  <a href={f.href} className="flex items-baseline justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface" rel="noreferrer noopener">
                    <span className="font-display text-[15px]">{f.label}</span>
                    <span className="mono text-[11px] uppercase tracking-[0.14em] text-ink-2">{f.note}</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mono mt-4 text-[13px] text-ink-2">
              <a href={`${WALLET.downloads}SHA256SUMS`} className="link" rel="noreferrer noopener">
                SHA256SUMS
              </a>{" "}
              ·{" "}
              <a href={`${WALLET.downloads}SHA256SUMS.mldsa65.json`} className="link" rel="noreferrer noopener">
                ML-DSA-65 signature
              </a>{" "}
              ·{" "}
              <a href={`${WALLET.downloads}wallet-release.pub`} className="link" rel="noreferrer noopener">
                public key
              </a>{" "}
              ·{" "}
              <a href={`${WALLET.downloads}minerva-wallet-extension-${WALLET.version}-chrome-mv3.zip`} className="link" rel="noreferrer noopener">
                Chrome zip
              </a>{" "}
              (signed, for manual install) ·{" "}
              <a href={WALLET.githubReleases} className="link" rel="noreferrer noopener">
                GitHub Releases
              </a>{" "}
              (macOS and Windows desktop, unsigned){" "}
              · no iOS build ·{" "}
              <Link href="/privacy/" className="link">
                privacy policy
              </Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
