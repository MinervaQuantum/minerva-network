import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { TopNav } from "@/components/TopNav";
import { SITE_URL, SOCIAL } from "@/lib/config";
import { TokenStrip, XIcon } from "@/components/Links";

const display = Space_Grotesk({ subsets: ["latin"], display: "swap", variable: "--font-display" });
const body = Inter({ subsets: ["latin"], display: "swap", variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], display: "swap", variable: "--font-mono" });

const TITLE = "Minerva Explorer";
const DESCRIPTION =
  "Blocks, MinervaPQTxV1 transactions, ML-DSA-65 accounts, tokens, verified contracts and post-quantum proofs on the Minerva testnet (chain 77138).";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s · Minerva Explorer" },
  description: DESCRIPTION,
  applicationName: TITLE,
  keywords: ["Minerva", "block explorer", "post-quantum", "ML-DSA-65", "MinervaPQTxV1", "chain 77138", "MRV"],
  openGraph: { type: "website", siteName: TITLE, title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#06071a",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <div className="ex-page">
          <TopNav />
          <main className="ex-wrap ex-main">{children}</main>
          <footer className="ex-wrap ex-footer">
            <TokenStrip />
            <p className="ex-foot">
              Minerva Explorer reads the public indexer and the testnet RPC. Testnet data; test tokens only.
            </p>
            <p className="ex-foot-links">
              <a href={SOCIAL.website}>minervachain.org</a>
              <a href="https://testnet.minervachain.org/bridge">Bridge</a>
              <a href="/api">API</a>
              <a href={SOCIAL.blockscout} title="Independent Blockscout instance for cross-checking">Blockscout</a>
              <a href={SOCIAL.github}>GitHub</a>
              <a href={SOCIAL.x} target="_blank" rel="noopener noreferrer" className="ex-foot-x"><XIcon size={13} /> X</a>
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
