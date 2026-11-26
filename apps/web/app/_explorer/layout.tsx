import type { Metadata } from "next";
import Link from "next/link";
import { HeadPoller } from "@/components/explorer/HeadPoller";
import { LiveBadge } from "@/components/explorer/LiveBadge";
import { ExplorerCommandBar } from "@/components/explorer/ExplorerCommandBar";
import { ExplorerBackdrop } from "@/components/explorer/ExplorerBackdrop";
import { ExplorerSceneMount } from "@/components/explorer/ExplorerSceneMount";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://explorer.minervachain.org";

const TITLE = "Minerva Explorer — live Minerva testnet explorer";
const DESCRIPTION =
  "Minerva Explorer reads the live Minerva testnet: blocks, MinervaPQTxV1 transactions, ML-DSA-65 accounts, the native bridge, and reconstructed post-quantum proofs — straight from the public RPC, no indexer.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE,
    template: "%s · Minerva Explorer",
  },
  description: DESCRIPTION,
  applicationName: "Minerva Explorer",
  category: "technology",
  keywords: [
    "Minerva Explorer",
    "Minerva",
    "Minerva testnet",
    "block explorer",
    "post-quantum blockchain",
    "ML-DSA-65",
    "MinervaPQTxV1",
    "post-quantum proofs",
    "EVM L1",
    "chain 77138",
  ],
  alternates: { canonical: "/explorer" },
  openGraph: {
    type: "website",
    siteName: "Minerva Explorer",
    url: "/explorer",
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

const NAV = [
  { href: "/explorer", label: "Overview" },
  { href: "/explorer/blocks", label: "Blocks" },
  { href: "/explorer/proofs", label: "Proofs" },
  { href: "/", label: "Minerva ↗" },
];

// Datasheet masthead metadata strip.
const SPEC = [
  ["REV", "0.1"],
  ["NET", "MINERVA-TESTNET"],
  ["CHAIN", "77138"],
  ["RPC", "testnet.minervachain.org"],
];

export default function ExplorerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // `.qx` scopes the inverted "datasheet" palette to the explorer subtree
    // only — the dark landing is untouched.
    <div className="qx relative min-h-screen">
      <HeadPoller />

      {/* Inverted background: paper graph-grid + faint ink plotter lattice
          that twitches on each new block. Global landing canvas is
          suppressed on /explorer (SceneRootMount), so only this is alive. */}
      <ExplorerBackdrop />
      <ExplorerSceneMount />

      {/* Datasheet masthead */}
      <header className="sticky top-0 z-30 border-b border-mv-line-strong bg-mv-ink">
        <div className="mx-auto max-w-[1440px] px-6 pt-24 md:px-10 md:pt-28">
          <div className="flex flex-col gap-4 pb-3 md:flex-row md:items-end md:gap-8">
            <div className="flex items-baseline gap-3">
              <Link
                href="/explorer"
                data-magnet
                data-cursor="link"
                className="font-display text-2xl font-bold tracking-tight text-mv-bone"
              >
                MINERVA EXPLORER
              </Link>
              <span className="mv-label text-mv-mist">
                // LIVE TESTNET EXPLORER
              </span>
            </div>
            <div className="flex items-center gap-6 md:ml-2">
              <LiveBadge />
            </div>
            <nav
              className="flex flex-wrap gap-5 md:ml-auto"
              aria-label="Explorer"
            >
              {NAV.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  data-magnet
                  data-cursor="link"
                  className="mv-label text-mv-mist transition-colors hover:text-mv-bone"
                >
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>

          {/* spec metadata strip */}
          <div className="flex flex-wrap items-center gap-x-8 gap-y-1 border-t border-mv-line py-2">
            {SPEC.map(([k, v]) => (
              <span key={k} className="mv-label text-mv-mist">
                {k}{" "}
                <span className="ml-1 text-mv-bone">{v}</span>
              </span>
            ))}
          </div>

          <div className="py-3">
            <ExplorerCommandBar />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-6 py-16 md:px-10 md:py-20">
        {children}
      </main>
    </div>
  );
}
