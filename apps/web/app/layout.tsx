import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { NavBar } from "@/components/ui/NavBar";
import { Footer } from "@/components/ui/Footer";
import { SITE_URL } from "@/lib/site";

// Fonts are served from this origin (variable woff2, latin and latin-ext subsets); no third-party font requests.
const display = localFont({
  src: [
    { path: "./fonts/space-grotesk-latin.woff2", weight: "300 700", style: "normal" },
    { path: "./fonts/space-grotesk-latin-ext.woff2", weight: "300 700", style: "normal" },
  ],
  variable: "--font-space-grotesk",
  display: "swap",
});

const body = localFont({
  src: [
    { path: "./fonts/inter-latin.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/inter-latin-ext.woff2", weight: "100 900", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

const mono = localFont({
  src: [
    { path: "./fonts/jetbrains-mono-latin.woff2", weight: "100 800", style: "normal" },
    { path: "./fonts/jetbrains-mono-latin-ext.woff2", weight: "100 800", style: "normal" },
  ],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Minerva — Proof-of-Work Layer 1 with post-quantum accounts",
    template: "%s · Minerva",
  },
  description:
    "Mineable Layer 1 with EVM smart contracts and ML-DSA-65 account authorization enforced by consensus. Mainnet live since December 2026, wallet, SDK and documentation.",
  openGraph: {
    type: "website",
    siteName: "Minerva",
    title: "Minerva — Proof-of-Work Layer 1 with post-quantum accounts",
    description:
      "Proof of Work, EVM smart contracts, ML-DSA-65 account signatures verified at block validation. Testnet 77138 is live.",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#06071a",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body className="min-h-screen bg-navy text-ink">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-ink focus:px-3 focus:py-2 focus:text-navy"
        >
          Skip to content
        </a>
        <NavBar />
        <main id="main">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
