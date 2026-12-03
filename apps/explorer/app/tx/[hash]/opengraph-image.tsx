import { OG_SIZE, ogCard } from "@/lib/og";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Minerva transaction";

export default async function Image({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  return ogCard({ eyebrow: "Transaction", title: hash.toLowerCase(), sub: "Minerva testnet · chain 77138" });
}
