import { OG_SIZE, ogCard } from "@/lib/og";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Minerva address";

export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  return ogCard({ eyebrow: "Address", title: address.toLowerCase(), sub: "Minerva testnet · chain 77138" });
}
